"""Glue between Django models and the agent package."""
import logging

from asgiref.sync import async_to_sync
from django.conf import settings
from django.utils import timezone

from agent import config as agent_config
from agent.graph import prepare_state

from interviews.models import Evaluation, Interview

log = logging.getLogger(__name__)


def build_initial_state(interview: Interview) -> dict:
    candidate = interview.candidate
    job = candidate.job
    return {
        "jd_text": job.jd_text[: agent_config.JD_MAX_CHARS],
        "cv_text": candidate.cv_text[: agent_config.CV_MAX_CHARS],
        "candidate_name": candidate.name,
        "job_title": job.title,
        "company_name": job.company.name,
        "max_questions": interview.max_questions,
        "max_minutes": settings.INTERVIEW_MAX_MINUTES,
        "elapsed_seconds": 0,
        "phase": "init",
        "topic_idx": 0,
        "followups": 0,
        "clarifies": 0,
        "transcript": [],
        "turn_notes": [],
    }


def prepare_interview(interview: Interview) -> None:
    """Analyse CV vs JD and plan questions at link-creation time (sync, called from a view).
    If the LLM is unavailable the interview still works - the agent will do it lazily."""
    state = build_initial_state(interview)
    try:
        state = async_to_sync(prepare_state)(state)
    except Exception:
        log.exception("Could not pre-compute interview plan; falling back to lazy init")
    interview.agent_state = state
    interview.save(update_fields=["agent_state"])


def load_state(interview_id: int) -> dict:
    return Interview.objects.get(pk=interview_id).agent_state or {}


def save_evaluation(interview_id: int, report: dict) -> Evaluation:
    interview = Interview.objects.get(pk=interview_id)
    evaluation, _ = Evaluation.objects.update_or_create(
        interview=interview,
        defaults={
            "technical_score": report["technical_score"],
            "communication_score": report["communication_score"],
            "recommendation": report["recommendation"],
            "strengths": report["strengths"],
            "weak_areas": report["weak_areas"],
            "topic_breakdown": report["topic_breakdown"],
            "summary": report["summary"],
        },
    )
    if interview.status != Interview.Status.COMPLETED:
        interview.status = Interview.Status.COMPLETED
        interview.ended_at = interview.ended_at or timezone.now()
        interview.save(update_fields=["status", "ended_at"])
    return evaluation
