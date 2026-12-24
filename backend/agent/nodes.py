import json
import logging
from typing import Any, Dict, List

from . import config, prompts
from .llm import chat, chat_json, clean_spoken
from .state import InterviewState

VALID_ACTIONS = {"followup", "clarify", "next", "wrap_up"}
log = logging.getLogger(__name__)


# --------------------------------------------------------------------------- helpers
def format_transcript(transcript: List[Dict[str, str]], last_n: int = 8) -> str:
    lines = [
        f"{'Interviewer' if t['role'] == 'ai' else 'Candidate'}: {t['text']}"
        for t in transcript[-last_n:]
    ]
    return "\n".join(lines) or "(no conversation yet)"


def persona(state: InterviewState) -> str:
    company = state.get("company_name") or ""
    return prompts.PERSONA.format(
        job_title=state.get("job_title", "this role"),
        company_clause=f" at {company}" if company else "",
    )


def first_name(state: InterviewState) -> str:
    name = (state.get("candidate_name") or "").strip()
    return name.split()[0] if name else "there"


def _fallback_plan(state: InterviewState, n: int) -> List[Dict[str, Any]]:
    title = state.get("job_title", "this role")
    base = [
        ("Background and recent work", "cv", "Understand their most relevant recent project and their exact contribution."),
        ("Core skills for the role", "jd", f"Check hands-on depth in the core skills needed for {title}."),
        ("Problem solving", "jd", "Hear a concrete story about debugging or solving a hard technical problem."),
        ("Quality and production", "jd", "Understand how they test, deploy and monitor their work."),
        ("Skill gaps", "gap", "See how they approach things they have not done before."),
        ("Collaboration", "jd", "Learn how they work with teammates and stakeholders."),
    ]
    out = []
    for i in range(n):
        topic, source, focus = base[i % len(base)]
        out.append({
            "topic": topic, "source": source, "focus": focus,
            "opening_question": f"Tell me about your experience with {topic.lower()}.",
            "difficulty": "medium",
        })
    return out


# --------------------------------------------------------------------------- nodes
async def analyze_context(state: InterviewState) -> Dict[str, Any]:
    data = await chat_json(
        prompts.ANALYZE_SYSTEM,
        prompts.ANALYZE_USER.format(
            job_title=state.get("job_title", ""),
            jd_text=state.get("jd_text", "")[: config.JD_MAX_CHARS],
            cv_text=state.get("cv_text", "")[: config.CV_MAX_CHARS],
        ),
        temperature=0.2,
    )
    return {"analysis": data}


async def plan_questions(state: InterviewState) -> Dict[str, Any]:
    n = int(state.get("max_questions") or config.DEFAULT_MAX_QUESTIONS)
    data = await chat_json(
        prompts.PLAN_SYSTEM,
        prompts.PLAN_USER.format(
            job_title=state.get("job_title", ""),
            analysis_json=json.dumps(state.get("analysis", {}), indent=2),
            n=n,
            minutes=state.get("max_minutes") or config.DEFAULT_MAX_MINUTES,
        ),
        temperature=0.4,
    )
    topics = [t for t in (data.get("topics") or []) if isinstance(t, dict) and t.get("topic")]
    topics = topics[:n]
    if len(topics) < min(n, 3):
        topics = _fallback_plan(state, n)
    return {"plan": topics, "topic_idx": 0, "followups": 0, "clarifies": 0, "phase": "ready"}


async def ask_question(state: InterviewState) -> Dict[str, Any]:
    plan = state["plan"]
    idx = min(state.get("topic_idx", 0), len(plan) - 1)
    topic = plan[idx]
    transcript = state.get("transcript", [])
    is_first = not transcript

    instruction = (
        prompts.ASK_FIRST.format(minutes=state.get("max_minutes") or config.DEFAULT_MAX_MINUTES)
        if is_first
        else prompts.ASK_NEXT
    )
    user = prompts.ASK_USER.format(
        candidate_name=first_name(state),
        position=idx + 1,
        total=len(plan),
        topic=topic.get("topic", ""),
        focus=topic.get("focus", ""),
        opening_question=topic.get("opening_question", ""),
        transcript=format_transcript(transcript),
        instruction=instruction,
    )
    try:
        text = clean_spoken(await chat(persona(state), user, temperature=0.6, max_tokens=220))
    except Exception:
        log.exception("ask_question LLM call failed; using the planned opening question")
        text = ""
    if not text:  # an LLM outage must not stall the call: ask the planned question verbatim
        question = clean_spoken(topic.get("opening_question", "")) or f"Tell me about {topic.get('topic', 'your experience')}."
        if is_first:
            text = f"Hi {first_name(state)}, thanks for joining. Let's get started. {question}"
        else:
            text = f"Thanks. Let's move on. {question}"
    return {
        "reply": text,
        "transcript": transcript + [{"role": "ai", "text": text}],
        "phase": "interview",
        "action": "ask",
    }


async def decide(state: InterviewState) -> Dict[str, Any]:
    answer = (state.get("candidate_input") or "").strip()
    transcript = state.get("transcript", []) + [{"role": "candidate", "text": answer}]
    plan = state["plan"]
    idx = min(state.get("topic_idx", 0), len(plan) - 1)
    topic = plan[idx]
    followups = state.get("followups", 0)
    clarifies = state.get("clarifies", 0)
    remaining = len(plan) - idx - 1
    out_of_time = state.get("elapsed_seconds", 0) >= (state.get("max_minutes") or config.DEFAULT_MAX_MINUTES) * 60

    try:
        data = await chat_json(
            prompts.DECIDE_SYSTEM,
            prompts.DECIDE_USER.format(
                job_title=state.get("job_title", ""),
                topic=topic.get("topic", ""),
                focus=topic.get("focus", ""),
                followups=followups,
                max_followups=config.MAX_FOLLOWUPS_PER_TOPIC,
                remaining=remaining,
                transcript=format_transcript(transcript),
                answer=answer,
            ),
            temperature=0.3,
            max_tokens=500,
        )
    except Exception:  # an LLM hiccup must never kill the interview
        log.exception("decide LLM call failed; moving to the next topic")
        data = {}

    action = data.get("action") if data.get("action") in VALID_ACTIONS else "next"
    spoken = clean_spoken(data.get("spoken_reply", ""))

    # --- guardrails enforced in code, not left to the model --------------------------
    if action == "followup" and followups >= config.MAX_FOLLOWUPS_PER_TOPIC:
        action = "next"
    if action == "clarify" and clarifies >= config.MAX_CLARIFIES_PER_TOPIC:
        action = "next"
    if action in ("followup", "clarify") and not spoken:
        action = "next"
    if action == "next" and remaining <= 0:
        action = "wrap_up"
    if out_of_time:
        action = "wrap_up"

    update: Dict[str, Any] = {"transcript": transcript, "candidate_input": "", "action": action}

    if action != "clarify":
        notes = list(state.get("turn_notes", []))
        notes.append({
            "topic": topic.get("topic", ""),
            "quality": data.get("quality", "ok"),
            "technical_note": data.get("technical_note", ""),
            "communication_note": data.get("communication_note", ""),
        })
        update["turn_notes"] = notes

    if action in ("followup", "clarify"):
        update["reply"] = spoken
        update["transcript"] = transcript + [{"role": "ai", "text": spoken}]
        if action == "followup":
            update["followups"] = followups + 1
        else:
            update["clarifies"] = clarifies + 1
    return update


async def advance_topic(state: InterviewState) -> Dict[str, Any]:
    return {"topic_idx": state.get("topic_idx", 0) + 1, "followups": 0, "clarifies": 0}


async def wrap_up(state: InterviewState) -> Dict[str, Any]:
    try:
        text = clean_spoken(
            await chat(
                persona(state),
                prompts.WRAP_UP.format(candidate_name=first_name(state)),
                temperature=0.5,
                max_tokens=120,
            )
        )
    except Exception:
        log.exception("wrap_up LLM call failed; using the standard closing")
        text = ""
    if not text:
        text = (
            f"That's all the questions I have, {first_name(state)}. Thank you for your time today. "
            "The hiring team will review the interview and be in touch. Goodbye."
        )
    return {
        "reply": text,
        "transcript": state.get("transcript", []) + [{"role": "ai", "text": text}],
        "phase": "done",
    }
