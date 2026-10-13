import os

from dotenv import load_dotenv

load_dotenv()

GROQ_LLM_MODEL = os.getenv("GROQ_LLM_MODEL", "openai/gpt-oss-120b")
GROQ_STT_MODEL = os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")
STT_LANGUAGE = os.getenv("STT_LANGUAGE", "en")  # empty string = auto-detect

EDGE_TTS_VOICE = os.getenv("EDGE_TTS_VOICE", "en-US-AriaNeural")
EDGE_TTS_RATE = os.getenv("EDGE_TTS_RATE", "+5%")

MAX_FOLLOWUPS_PER_TOPIC = int(os.getenv("MAX_FOLLOWUPS_PER_TOPIC", "1"))
MAX_CLARIFIES_PER_TOPIC = 2
DEFAULT_MAX_QUESTIONS = 6
DEFAULT_MAX_MINUTES = int(os.getenv("INTERVIEW_MAX_MINUTES", "20"))

CV_MAX_CHARS = 9000
JD_MAX_CHARS = 5000
