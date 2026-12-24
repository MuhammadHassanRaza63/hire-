"""Speech-to-text (Groq Whisper) and text-to-speech (edge-tts)."""
import asyncio
import re

import edge_tts
from groq import AsyncGroq

from agent import config

_client = None
_NOISE_TRANSCRIPTS = {"", "you", "thanks for watching", "thank you for watching", "bye"}


_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")
TTS_TIMEOUT_SECONDS = 20


def chunk_text_for_tts(text: str, max_chars: int = 220) -> list[str]:
    """Split a reply into short pieces for TTS, at sentence boundaries where possible.

    Short sentences are packed together up to `max_chars`; a single sentence longer
    than that is split at the last space before the limit (never mid-word)."""
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return []

    pieces = []
    for sentence in _SENTENCE_END.split(cleaned):
        while len(sentence) > max_chars:
            cut = sentence.rfind(" ", 0, max_chars)
            if cut <= 0:
                cut = max_chars
            pieces.append(sentence[:cut].strip())
            sentence = sentence[cut:].strip()
        if sentence:
            pieces.append(sentence)

    chunks = []
    for piece in pieces:
        if chunks and len(chunks[-1]) + 1 + len(piece) <= max_chars:
            chunks[-1] = f"{chunks[-1]} {piece}"
        else:
            chunks.append(piece)
    return chunks


def stt_prompt(state: dict) -> str:
    """A short vocabulary hint for Whisper so job-specific terms (Kubernetes, PyTorch...)
    are spelled correctly. Whisper only uses the last ~224 tokens, so keep it brief."""
    analysis = (state or {}).get("analysis") or {}
    skills = []
    for key in ("required_skills", "matched_skills"):
        for item in analysis.get(key) or []:
            item = str(item).strip()
            if item and item not in skills:
                skills.append(item)
    title = (state or {}).get("job_title", "")
    if not skills and not title:
        return ""
    hint = f"Technical interview for {title}." if title else "Technical interview."
    if skills:
        hint += " Topics: " + ", ".join(skills) + "."
    return hint[:600]


def _get_client() -> AsyncGroq:
    global _client
    if _client is None:
        # reads GROQ_API_KEY from the environment; retries transient 5xx / timeouts itself
        _client = AsyncGroq(max_retries=2, timeout=30.0)
    return _client


def guess_ext(data: bytes) -> str:
    if data[:4] == b"\x1aE\xdf\xa3":
        return "webm"
    if data[4:8] == b"ftyp":
        return "mp4"
    if data[:4] == b"OggS":
        return "ogg"
    if data[:4] == b"RIFF":
        return "wav"
    return "webm"


async def transcribe(audio: bytes, prompt: str = "") -> str:
    kwargs = {
        "file": (f"answer.{guess_ext(audio)}", audio),
        "model": config.GROQ_STT_MODEL,
        "temperature": 0.0,
    }
    if config.STT_LANGUAGE:
        kwargs["language"] = config.STT_LANGUAGE
    if prompt:
        kwargs["prompt"] = prompt
    resp = await _get_client().audio.transcriptions.create(**kwargs)
    text = (getattr(resp, "text", "") or "").strip()
    return "" if text.lower().strip(" .!?,") in _NOISE_TRANSCRIPTS else text


async def synthesize(text: str) -> bytes:
    """Return MP3 bytes for all of `text`. Callers wanting lower latency should split
    long replies with `chunk_text_for_tts` and synthesise each piece.

    edge-tts talks to a free endpoint that occasionally stalls, so each attempt is
    time-boxed and retried once. Raises if both attempts fail."""
    if not (text or "").strip():
        return b""
    last_exc = None
    for _ in range(2):
        try:
            audio = await asyncio.wait_for(_synthesize_once(text), TTS_TIMEOUT_SECONDS)
            if audio:
                return audio
        except Exception as exc:  # timeout, network, service error
            last_exc = exc
    if last_exc:
        raise last_exc
    return b""


async def _synthesize_once(text: str) -> bytes:
    communicate = edge_tts.Communicate(text, config.EDGE_TTS_VOICE, rate=config.EDGE_TTS_RATE)
    buf = bytearray()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.extend(chunk["data"])
    return bytes(buf)
