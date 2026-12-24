import logging
from datetime import timedelta

from asgiref.sync import async_to_sync
from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.authtoken.models import Token
from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from agent.evaluation import generate_report

from .models import Candidate, Company, Interview, JobPosting
from .serializers import (
    ExtendInterviewSerializer,
    InterviewCreateSerializer,
    InterviewDetailSerializer,
    InterviewListSerializer,
    JobSerializer,
    RegisterSerializer,
)
from .services import notify, pipeline
from .services.cv_parser import CVParseError, extract_pdf_text

log = logging.getLogger(__name__)


def auth_payload(user, token):
    return {
        "token": token.key,
        "username": user.username,
        "company": user.company.name if user.company else "",
    }


def ensure_company(user):
    """Superusers made with createsuperuser have no company yet."""
    if user.company is None:
        user.company = Company.objects.create(name=f"{user.username}'s company")
        user.save(update_fields=["company"])
    return user.company


def company_interviews(user):
    company = ensure_company(user)
    return (
        Interview.objects.filter(candidate__job__company=company)
        .select_related("candidate__job", "evaluation")
        .prefetch_related("turns")
    )


def email_interview_link(interview):
    """Best-effort candidate notification. Returns (emailed, error_message)."""
    if not interview.candidate.email:
        return False, "The candidate has no email address, so the link was not sent."
    if notify.send_interview_link(interview):
        return True, ""
    return False, "The link could not be emailed. Copy it and send it manually."


# --------------------------------------------------------------------------- auth
class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(auth_payload(user, token), status=status.HTTP_201_CREATED)


class LoginView(ObtainAuthToken):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]  # slows down password guessing
    throttle_scope = "auth"

    def post(self, request, *args, **kwargs):
        ser = self.serializer_class(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        user = ser.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response(auth_payload(user, token))


class MeView(APIView):
    def get(self, request):
        ensure_company(request.user)
        return Response({"username": request.user.username, "company": request.user.company.name})


# --------------------------------------------------------------------------- HR dashboard
class JobListView(generics.ListAPIView):
    serializer_class = JobSerializer

    def get_queryset(self):
        return JobPosting.objects.filter(company=ensure_company(self.request.user))


class InterviewListCreateView(APIView):
    def get_throttles(self):
        # Creating an interview runs paid LLM calls, so it gets its own, tighter limit.
        if self.request.method == "POST":
            self.throttle_scope = "create_interview"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get(self, request):
        qs = company_interviews(request.user)
        return Response(InterviewListSerializer(qs, many=True).data)

    def post(self, request):
        ser = InterviewCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        company = ensure_company(request.user)

        try:
            cv_text = extract_pdf_text(d["cv"])
        except CVParseError as exc:
            return Response({"cv": [str(exc)]}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            job, _ = JobPosting.objects.get_or_create(
                company=company,
                title=d["job_title"].strip(),
                jd_text=d["jd_text"].strip(),
                defaults={"created_by": request.user},
            )
            candidate = Candidate.objects.create(
                job=job,
                name=d["candidate_name"].strip(),
                email=d.get("candidate_email", ""),
                cv_file=d["cv"],
                cv_text=cv_text,
            )
            interview = Interview.objects.create(
                candidate=candidate,
                expires_at=timezone.now() + timedelta(hours=d["ttl_hours"]),
                max_questions=d["max_questions"],
            )

        # Slow LLM work (CV vs JD analysis + question plan) happens now, not during the call.
        pipeline.prepare_interview(interview)

        # Email is best-effort: it must never fail interview creation.
        emailed, email_error = False, ""
        if d.get("send_email"):
            emailed, email_error = email_interview_link(interview)

        interview = company_interviews(request.user).get(pk=interview.pk)
        data = InterviewListSerializer(interview).data
        data["emailed"] = emailed
        data["email_error"] = email_error
        return Response(data, status=status.HTTP_201_CREATED)


class InterviewDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = InterviewDetailSerializer

    def get_queryset(self):
        return company_interviews(self.request.user)

    def perform_destroy(self, instance):
        instance.candidate.delete()  # cascades to the interview, transcript and evaluation


class ExtendInterviewView(APIView):
    """Give the candidate more time: push the expiry forward and optionally re-send the link."""

    def post(self, request, pk):
        interview = get_object_or_404(company_interviews(request.user), pk=pk)
        if interview.status == Interview.Status.COMPLETED:
            return Response(
                {"detail": "This interview is already completed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser = ExtendInterviewSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        base = max(timezone.now(), interview.expires_at)
        interview.expires_at = base + timedelta(hours=d["hours"])
        interview.save(update_fields=["expires_at"])

        emailed, email_error = False, ""
        if d.get("send_email"):
            emailed, email_error = email_interview_link(interview)

        interview = company_interviews(request.user).get(pk=pk)
        data = InterviewDetailSerializer(interview).data
        data["emailed"] = emailed
        data["email_error"] = email_error
        return Response(data)


class EvaluateInterviewView(APIView):
    """(Re)generate the evaluation - useful if the call dropped half-way."""

    def post(self, request, pk):
        interview = get_object_or_404(company_interviews(request.user), pk=pk)
        if not interview.turns.filter(role="candidate").exists():
            return Response(
                {"detail": "There is no candidate speech to evaluate yet."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            report = async_to_sync(generate_report)(interview.agent_state or {})
        except Exception:
            log.exception("Evaluation failed for interview %s", interview.pk)
            return Response(
                {"detail": "The evaluation service failed. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        pipeline.save_evaluation(interview.pk, report)
        interview = company_interviews(request.user).get(pk=pk)
        return Response(InterviewDetailSerializer(interview).data)


# --------------------------------------------------------------------------- candidate (public)
class PublicInterviewView(APIView):
    """Lets the candidate page know whether a link is usable. Exposes nothing sensitive."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, token):
        iv = get_object_or_404(
            Interview.objects.select_related("candidate__job__company"), token=token
        )
        if iv.status == Interview.Status.COMPLETED:
            state = "completed"
        elif iv.is_expired:
            state = "expired"
        else:
            state = "valid"
        return Response({
            "state": state,
            "candidate_name": iv.candidate.name,
            "job_title": iv.candidate.job.title,
            "company_name": iv.candidate.job.company.name,
            "expires_at": iv.expires_at,
            "max_minutes": settings.INTERVIEW_MAX_MINUTES,
        })
