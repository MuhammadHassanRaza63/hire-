from typing import Any, Dict, List, TypedDict


class InterviewState(TypedDict, total=False):
    """Everything the interview agent needs. Fully JSON-serialisable so it can be
    stored in Interview.agent_state and resumed after a reconnect."""

    # --- inputs -------------------------------------------------------------
    jd_text: str
    cv_text: str
    candidate_name: str
    job_title: str
    company_name: str
    max_questions: int
    max_minutes: int
    elapsed_seconds: int

    # --- analysis & plan (built once, before the call starts) ------------
    analysis: Dict[str, Any]
    plan: List[Dict[str, Any]]

    # --- progress -------------------------------------------------------------
    phase: str  # init -> ready -> interview -> done
    topic_idx: int
    followups: int
    clarifies: int
    transcript: List[Dict[str, str]]  # {"role": "ai" | "candidate", "text": "..."}
    turn_notes: List[Dict[str, Any]]  # per-answer notes used for the final report

    # --- per-turn I/O ------------------------------------------------------
    candidate_input: str
    reply: str
    action: str
