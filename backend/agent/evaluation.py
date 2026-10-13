import json
from typing import Any, Dict

from . import prompts
from .llm import chat_json
from .nodes import format_transcript

RECOMMENDATIONS = {"strong_hire", "hire", "maybe", "no_hire"}


def _score(value: Any, hi: int = 100) -> int:
    try:
        return max(0, min(hi, int(round(float(value)))))
    except (TypeError, ValueError):
        return 0


def _str_list(value: Any, limit: int = 8):
    if not isinstance(value, list):
        return []
    return [str(x).strip() for x in value if str(x).strip()][:limit]


async def generate_report(state: Dict[str, Any]) -> Dict[str, Any]:
    transcript = state.get("transcript", [])
    answered = sum(1 for t in transcript if t.get("role") == "candidate")

    if answered == 0:
        return {
            "technical_score": 0,
            "communication_score": 0,
            "recommendation": "no_hire",
            "strengths": [],
            "weak_areas": ["The candidate did not answer any questions."],
            "topic_breakdown": [],
            "summary": "The interview ended before the candidate answered any questions, so no evaluation is possible.",
        }

    data = await chat_json(
        prompts.REPORT_SYSTEM,
        prompts.REPORT_USER.format(
            job_title=state.get("job_title", ""),
            jd_text=state.get("jd_text", "")[:4000],
            analysis_json=json.dumps(state.get("analysis", {}), indent=1),
            notes_json=json.dumps(state.get("turn_notes", []), indent=1),
            transcript=format_transcript(transcript, last_n=200),
        ),
        temperature=0.2,
        max_tokens=2000,
    )

    breakdown = []
    for item in data.get("topic_breakdown") or []:
        if isinstance(item, dict) and item.get("topic"):
            breakdown.append({
                "topic": str(item["topic"]),
                "score": _score(item.get("score"), 10),
                "comment": str(item.get("comment", "")),
            })

    recommendation = data.get("recommendation")
    return {
        "technical_score": _score(data.get("technical_score")),
        "communication_score": _score(data.get("communication_score")),
        "recommendation": recommendation if recommendation in RECOMMENDATIONS else "maybe",
        "strengths": _str_list(data.get("strengths")),
        "weak_areas": _str_list(data.get("weak_areas")),
        "topic_breakdown": breakdown,
        "summary": str(data.get("summary", "")).strip() or "No summary was generated.",
    }
