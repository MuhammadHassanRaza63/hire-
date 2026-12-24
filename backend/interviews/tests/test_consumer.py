"""WebSocket consumer: origin check, one live session per interview, limits, silence nudge."""
from datetime import timedelta
from unittest.mock import AsyncMock, patch

from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from django.utils import timezone

from config.asgi import application
from interviews import consumers
from interviews.models import Candidate, Company, Interview, JobPosting

ORIGIN = (b"origin", b"http://localhost:3000")
MEMORY_LAYER = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


@database_sync_to_async
def make_interview(phase="interview"):
    company = Company.objects.create(name="Acme")
    job = JobPosting.objects.create(company=company, title="Backend Engineer", jd_text="jd")
    candidate = Candidate.objects.create(job=job, name="Sara Khan", cv_text="cv")
    state = {
        "phase": phase, "plan": [{"topic": "Python"}], "topic_idx": 0, "transcript": [],
        "reply": "What have you built with Python?",
    }
    return Interview.objects.create(
        candidate=candidate, expires_at=timezone.now() + timedelta(hours=1), agent_state=state
    )


def communicator(interview, origin=ORIGIN):
    headers = [origin] if origin else []
    return WebsocketCommunicator(application, f"/ws/interview/{interview.token}/", headers=headers)


@override_settings(CHANNEL_LAYERS=MEMORY_LAYER)
class ConsumerTests(TransactionTestCase):
    async def test_rejects_sockets_from_other_origins(self):
        iv = await make_interview()
        comm = communicator(iv, origin=(b"origin", b"https://evil.example"))
        connected, _ = await comm.connect()
        self.assertFalse(connected)

    async def test_connects_from_the_frontend(self):
        iv = await make_interview()
        comm = communicator(iv)
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        msg = await comm.receive_json_from()
        self.assertEqual(msg["type"], "connected")
        await comm.disconnect()

    async def test_a_second_tab_takes_over_the_first(self):
        iv = await make_interview()
        first = communicator(iv)
        await first.connect()
        await first.receive_json_from()  # connected

        second = communicator(iv)
        await second.connect()
        self.assertEqual((await second.receive_json_from())["type"], "connected")

        msg = await first.receive_json_from()
        self.assertEqual(msg["type"], "error")
        self.assertEqual(msg["code"], "taken_over")
        await second.disconnect()

    async def test_oversized_audio_is_refused_before_transcription(self):
        iv = await make_interview()
        comm = communicator(iv)
        await comm.connect()
        await comm.receive_json_from()
        with override_settings(WS_MAX_AUDIO_BYTES=10), \
                patch.object(consumers.speech, "transcribe", AsyncMock()) as stt:
            await comm.send_to(bytes_data=b"x" * 5000)
            msg = await comm.receive_json_from()
        self.assertEqual(msg, {"type": "no_speech", "reason": "too_long"})
        stt.assert_not_awaited()
        await comm.disconnect()

    async def test_nudge_is_spoken_once_per_question(self):
        iv = await make_interview()
        comm = communicator(iv)
        await comm.connect()
        await comm.receive_json_from()
        with patch.object(consumers.speech, "synthesize", AsyncMock(return_value=b"")):
            await comm.send_json_to({"type": "nudge"})
            msg = await comm.receive_json_from()
            self.assertEqual(msg["type"], "ai_text")
            self.assertIn("Take your time", msg["text"])

            await comm.send_json_to({"type": "nudge"})
            self.assertTrue(await comm.receive_nothing(timeout=0.3))
        await comm.disconnect()
