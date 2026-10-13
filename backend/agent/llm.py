import json
import re

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq

from . import config


def _llm(temperature: float, json_mode: bool, max_tokens: int) -> ChatGroq:
    reasoning = "gpt-oss" in config.GROQ_LLM_MODEL

    kwargs = {
        "model": config.GROQ_LLM_MODEL,  # API key is read from GROQ_API_KEY
        "temperature": temperature,
        # reasoning tokens count against the limit, so leave room for them
        "max_tokens": max_tokens + (1500 if reasoning else 0),
        "max_retries": 2,
        "timeout": 60,
    }
    if reasoning:
        kwargs["reasoning_effort"] = "low"  # explicit parameter, NOT inside model_kwargs
    if json_mode:
        kwargs["model_kwargs"] = {"response_format": {"type": "json_object"}}
    return ChatGroq(**kwargs)


async def chat(system: str, user: str, temperature: float = 0.6, max_tokens: int = 300) -> str:
    msg = await _llm(temperature, False, max_tokens).ainvoke(
        [SystemMessage(content=system), HumanMessage(content=user)]
    )
    text = (msg.content or "").strip()
    if not text:
        raise ValueError("The model returned an empty reply (token limit or model issue).")
    return text


async def chat_json(system: str, user: str, temperature: float = 0.2, max_tokens: int = 1500) -> dict:
    msg = await _llm(temperature, True, max_tokens).ainvoke(
        [SystemMessage(content=system), HumanMessage(content=user)]
    )
    return parse_json(msg.content or "")


def parse_json(text: str) -> dict:
    try:
        data = json.loads(text)
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, TypeError):
        match = re.search(r"\{.*\}", text or "", re.S)
        if match:
            try:
                data = json.loads(match.group(0))
                return data if isinstance(data, dict) else {}
            except json.JSONDecodeError:
                pass
    return {}


def clean_spoken(text: str) -> str:
    """Strip markdown / role prefixes so the text is safe to feed to TTS."""
    text = re.sub(r"^\s*(alex|interviewer|ai)\s*:\s*", "", text or "", flags=re.I)
    text = text.replace("\u2011", "-").replace("\u2010", "-").replace("\u2013", "-")
    text = re.sub(r"\s*%", " percent", text)
    text = re.sub(r"[*_#`>]+", "", text)
    text = re.sub(r"\s+", " ", text).strip().strip('"').strip()
    return text