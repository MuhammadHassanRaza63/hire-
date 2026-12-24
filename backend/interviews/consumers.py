"""Real-time interview WebSocket.

Protocol (browser <-> server)
  client -> {"type": "start"}          begin (or resume) the interview
  client -> <binary>                   one complete spoken answer (webm/mp4/ogg), detected by browser-side VAD
  client -> {"type": "end"}            candidate ends early
  client -> {"type": "nudge"}          the candidate has been silent for a while

  server -> {"type": "connected", ...}
  server -> {"type": "thinking"}
  server -> {"type": "ai_text", "text", "final", "has_audio", "chunk_index", "chunk_count"}
                                       one per sentence-group of the reply; each is followed by
                                       its <binary mp3> when has_audio
  server -> {"type": "no_speech"}      nothing usable heard; client should listen again
  server -> {"type": "ended"}          interview finished
  server -> {"type": "error", "code", "message"}
"""
import asyncio
import copy
import json
import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.conf import settings
from django.utils import timezone

from agent.evaluation import generate_report
from agent.graph import run_turn
from interviews.models import Interview, TranscriptTurn
from interviews.services import pipeline, speech

log = logging.getLogger(__name__)
_background_tasks = set()  # keep strong refs so tasks are not garbage collected
MAX_NUDGES_PER_QUESTION = 1
NUDGE_TEXT = "Take your time. If you'd like me to repeat or rephrase the question, just say so."


class InterviewConsumer(AsyncWebsocketConsumer):
    interview_id = None
    state = None
    started_at = None
    busy = False
    group = None
    nudges = 0

    # ------------------------------------------------------------------ lifecycle
    async def connect(self):
        await self.accept()
        token = self.scope["url_route"]["kwargs"]["token"]
        info = await self._load(token)

        if info is None:
            return await self._fail("not_found", "This interview link is not valid.")
        if info["status"] == Interview.Status.COMPLETED:
            return await self._fail("completed", "This interview has already been completed.")
        if info["expired"]:
            return await self._fail("expired", "This interview link has expired.")

        self.interview_id = info["id"]
        self.state = info["state"]
        self.started_at = info["started_at"]

        # One live session per interview: a newer tab (or a reconnect) takes over and the
        # older socket is closed, so two sockets never run turns on the same state.
        self.group = f"interview-{self.interview_id}"
        await self.channel_layer.group_send(
            self.group, {"type": "session.takeover", "channel": self.channel_name}
        )
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self._send_json({
            "type": "connected",
            "candidate_name": info["candidate_name"],
            "job_title": info["job_title"],
        })

    async def disconnect(self, code):
        if self.group:
            await self.channel_layer.group_discard(self.group, self.channel_name)

    async def session_takeover(self, event):
        if event.get("channel") == self.channel_name:
            return
        self.interview_id = None  # ignore anything else this socket sends
        await self._fail("taken_over", "This interview was opened in another tab or window.")

    async def receive(self, text_data=None, bytes_data=None):
        if self.interview_id is None:
            return
        if bytes_data and len(bytes_data) > settings.WS_MAX_AUDIO_BYTES:
            return await self._send_json({"type": "no_speech", "reason": "too_long"})
        if bytes_data:
            return await self._guarded(self._handle_audio, bytes_data, soft=True)
        if text_data:
            try:
                msg = json.loads(text_data)
            except json.JSONDecodeError:
                return
            kind = msg.get("type")
            if kind == "start":
                await self._guarded(self._handle_start)
            elif kind == "end":
                await self._guarded(self._handle_early_end)
            elif kind == "nudge":
                await self._guarded(self._handle_nudge)

    # ------------------------------------------------------------------ handlers
    async def _handle_start(self):
        phase = self.state.get("phase", "init")
        if phase == "done":
            return await self._send_json({"type": "ended"})

        if phase == "interview" and self.state.get("reply"):  # resuming after a reconnect
            return await self._speak(self.state["reply"])

        await self._mark_started()
        state = await run_turn(copy.deepcopy(self.state))
        await self._commit(state, ai_text=state["reply"])
        await self._speak(state["reply"], final=state.get("phase") == "done")

    async def _handle_audio(self, data: bytes):
        if self.state.get("phase") != "interview":
            return
        if len(data) < 1500:
            return await self._send_json({"type": "no_speech"})

        await self._send_json({"type": "thinking"})
        text = await speech.transcribe(data, prompt=speech.stt_prompt(self.state))
        if len(text) < 2:
            return await self._send_json({"type": "no_speech"})

        state = copy.deepcopy(self.state)
        state["candidate_input"] = text
        state["elapsed_seconds"] = self._elapsed()
        state = await run_turn(state)

        self.nudges = 0
        await self._commit(state, candidate_text=text, ai_text=state.get("reply"))
        done = state.get("phase") == "done"
        await self._speak(state["reply"], final=done)
        if done:
            await self._finish()

    async def _handle_nudge(self):
        """A gentle prompt after a long silence. Not an LLM turn, and not saved to the state."""
        if self.state.get("phase") != "interview" or self.nudges >= MAX_NUDGES_PER_QUESTION:
            return
        self.nudges += 1
        await self._speak(NUDGE_TEXT)

    async def _handle_early_end(self):
        await self._finish()

    async def _guarded(self, fn, *args, soft=False):
        """Run one handler at a time; never let an exception kill the socket."""
        if self.busy:
            return
        self.busy = True
        try:
            await fn(*args)
        except Exception:
            log.exception("Interview %s: handler %s failed", self.interview_id, fn.__name__)
            if soft:
                await self._send_json({"type": "no_speech", "reason": "error"})
            else:
                await self._send_json({
                    "type": "error", "code": "server",
                    "message": "Something went wrong on our side. Refresh the page to continue.",
                })
        finally:
            self.busy = False

    # ------------------------------------------------------------------ helpers
    def _elapsed(self) -> int:
        return int((timezone.now() - self.started_at).total_seconds()) if self.started_at else 0

    async def _speak(self, text: str, final: bool = False):
        if not text:
            return
        chunks = speech.chunk_text_for_tts(text)
        if not chunks:
            return
        for idx, chunk in enumerate(chunks):
            audio = b""
            try:
                audio = await speech.synthesize(chunk)
            except Exception:
                log.exception("TTS failed; client will fall back to browser speech")
            await self._send_json({
                "type": "ai_text",
                "text": chunk,
                "final": final and idx == len(chunks) - 1,
                "has_audio": bool(audio),
                "chunk_index": idx,
                "chunk_count": len(chunks),
            })
            if audio:
                await self.send(bytes_data=audio)

    async def _send_json(self, payload: dict):
        await self.send(text_data=json.dumps(payload))

    async def _fail(self, code: str, message: str):
        await self._send_json({"type": "error", "code": code, "message": message})
        await self.close(code=4000)

    async def _commit(self, state, candidate_text=None, ai_text=None):
        self.state = state
        await self._persist(state, candidate_text, ai_text)

    async def _finish(self):
        await self._mark_completed()
        await self._send_json({"type": "ended"})
        task = asyncio.create_task(self._evaluate(self.interview_id))
        _background_tasks.add(task)
        task.add_done_callback(_background_tasks.discard)

    @staticmethod
    async def _evaluate(interview_id: int):
        try:
            state = await database_sync_to_async(pipeline.load_state)(interview_id)
            report = await generate_report(state)
            await database_sync_to_async(pipeline.save_evaluation)(interview_id, report)
        except Exception:
            log.exception("Evaluation failed for interview %s (HR can retry from the dashboard)", interview_id)

    # ------------------------------------------------------------------ database
    @database_sync_to_async
    def _load(self, token):
        iv = (
            Interview.objects.select_related("candidate__job__company")
            .filter(token=token)
            .first()
        )
        if iv is None:
            return None
        state = iv.agent_state or {}
        if not state.get("plan") and not state.get("phase"):
            state = pipeline.build_initial_state(iv)
        return {
            "id": iv.id,
            "status": iv.status,
            "expired": iv.is_expired,
            "state": state,
            "started_at": iv.started_at,
            "candidate_name": iv.candidate.name,
            "job_title": iv.candidate.job.title,
        }

    @database_sync_to_async
    def _mark_started(self):
        now = timezone.now()
        Interview.objects.filter(pk=self.interview_id, started_at__isnull=True).update(
            started_at=now, status=Interview.Status.LIVE
        )
        iv = Interview.objects.get(pk=self.interview_id)
        self.started_at = iv.started_at

    @database_sync_to_async
    def _mark_completed(self):
        Interview.objects.filter(pk=self.interview_id).update(
            status=Interview.Status.COMPLETED, ended_at=timezone.now()
        )

    @database_sync_to_async
    def _persist(self, state, candidate_text, ai_text):
        Interview.objects.filter(pk=self.interview_id).update(agent_state=state)
        rows = []
        if candidate_text:
            rows.append(TranscriptTurn(interview_id=self.interview_id, role="candidate", text=candidate_text))
        if ai_text:
            rows.append(TranscriptTurn(interview_id=self.interview_id, role="ai", text=ai_text))
        if rows:
            TranscriptTurn.objects.bulk_create(rows)
