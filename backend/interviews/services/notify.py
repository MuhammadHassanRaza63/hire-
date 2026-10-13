"""Candidate-facing email notifications.

Uses Django's configured email backend, which is the console backend in
development (the message is printed to the runserver console). Interview
creation must never fail because email did, so every error is logged and
reported to the caller as `False`.
"""
import logging

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

log = logging.getLogger(__name__)


def interview_url(interview) -> str:
    """The private link the candidate opens."""
    return f"{settings.FRONTEND_URL}/interview/{interview.token}"


def _first_name(name: str) -> str:
    return (name or "").strip().split(" ")[0] or "there"


def _expiry_label(interview) -> str:
    return timezone.localtime(interview.expires_at).strftime("%d %b %Y, %H:%M")


def build_body(interview, url: str) -> str:
    candidate = interview.candidate
    job = candidate.job
    company = job.company.name
    return (
        f"Hi {_first_name(candidate.name)},\n\n"
        f"{company} has invited you to a short spoken interview for the {job.title} role.\n\n"
        f"Start here (use Chrome and allow the microphone):\n{url}\n\n"
        "About the interview:\n"
        f"- It is led by an AI interviewer and takes about {settings.INTERVIEW_MAX_MINUTES} minutes.\n"
        f"- Your voice is transcribed. The transcript and an automated evaluation are shared with {company}.\n"
        "- Find a quiet spot, use headphones if you can, and speak naturally.\n\n"
        f"This link is personal to you and expires on {_expiry_label(interview)}.\n\n"
        f"Good luck,\n{company} via HirePlus\n"
    )


def build_subject(interview) -> str:
    return f"Your interview for {interview.candidate.job.title}"


def send_interview_link(interview) -> bool:
    """Email the candidate their interview link. Returns True only if it was sent."""
    candidate = interview.candidate
    if not candidate.email:
        log.info("Interview %s: candidate has no email address, no link sent", interview.pk)
        return False

    try:
        sent = send_mail(
            build_subject(interview),
            build_body(interview, interview_url(interview)),
            settings.DEFAULT_FROM_EMAIL,
            [candidate.email],
            fail_silently=False,
        )
    except Exception:
        log.exception("Interview %s: sending the link email failed", interview.pk)
        return False
    return bool(sent)
