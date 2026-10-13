"""Speech-to-text (Groq Whisper) and text-to-speech (edge-tts)."""
import edge_tts
from groq import AsyncGroq

from agent import config

_client = None
_NOISE_TRANSCRIPTS = {"", "you", "thanks for watching", "thank you for watching", "bye"}


def _get_client() -> AsyncGroq:
    global _client
    if _client is None:
        _client = AsyncGroq()  # reads GROQ_API_KEY from the environment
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


async def transcribe(audio: bytes) -> str:
    kwargs = {
        "file": (f"answer.{guess_ext(audio)}", audio),
        "model": config.GROQ_STT_MODEL,
        "temperature": 0.0,
    }
    if config.STT_LANGUAGE:
        kwargs["language"] = config.STT_LANGUAGE
    resp = await _get_client().audio.transcriptions.create(**kwargs)
    text = (getattr(resp, "text", "") or "").strip()
    return "" if text.lower().strip(" .!?,") in _NOISE_TRANSCRIPTS else text


async def synthesize(text: str) -> bytes:
    """Return MP3 bytes for `text`."""
    communicate = edge_tts.Communicate(text, config.EDGE_TTS_VOICE, rate=config.EDGE_TTS_RATE)
    buf = bytearray()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.extend(chunk["data"])
    return bytes(buf)
