from django.conf import settings
from django.db import transaction
from rest_framework import serializers

from .models import Evaluation, HRUser, Company, Interview, JobPosting, TranscriptTurn


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(min_length=8, write_only=True)
    company_name = serializers.CharField(max_length=200)

    def validate_password(self, value):
        from django.contrib.auth.password_validation import validate_password

        validate_password(value)
        return value

    def validate_username(self, value):
        if HRUser.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def create(self, data):
        with transaction.atomic():
            company = Company.objects.create(name=data["company_name"].strip())
            return HRUser.objects.create_user(
                username=data["username"],
                email=data["email"],
                password=data["password"],
                company=company,
            )


class JobSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobPosting
        fields = ["id", "title", "jd_text"]


class EvaluationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Evaluation
        fields = [
            "technical_score", "communication_score", "recommendation",
            "strengths", "weak_areas", "topic_breakdown", "summary", "created_at",
        ]


class TranscriptTurnSerializer(serializers.ModelSerializer):
    class Meta:
        model = TranscriptTurn
        fields = ["role", "text", "created_at"]


class InterviewListSerializer(serializers.ModelSerializer):
    candidate_name = serializers.CharField(source="candidate.name")
    candidate_email = serializers.CharField(source="candidate.email")
    job_title = serializers.CharField(source="candidate.job.title")
    interview_url = serializers.SerializerMethodField()
    is_expired = serializers.BooleanField(read_only=True)
    technical_score = serializers.SerializerMethodField()
    communication_score = serializers.SerializerMethodField()
    recommendation = serializers.SerializerMethodField()
    has_evaluation = serializers.SerializerMethodField()

    class Meta:
        model = Interview
        fields = [
            "id", "candidate_name", "candidate_email", "job_title", "status", "is_expired",
            "interview_url", "expires_at", "created_at", "started_at", "ended_at",
            "technical_score", "communication_score", "recommendation", "has_evaluation",
        ]

    def get_interview_url(self, obj):
        return f"{settings.FRONTEND_URL}/interview/{obj.token}"

    def _evaluation(self, obj):
        return getattr(obj, "evaluation", None)

    def get_technical_score(self, obj):
        ev = self._evaluation(obj)
        return ev.technical_score if ev else None

    def get_communication_score(self, obj):
        ev = self._evaluation(obj)
        return ev.communication_score if ev else None

    def get_recommendation(self, obj):
        ev = self._evaluation(obj)
        return ev.recommendation if ev else None

    def get_has_evaluation(self, obj):
        return self._evaluation(obj) is not None


class InterviewDetailSerializer(InterviewListSerializer):
    evaluation = serializers.SerializerMethodField()
    transcript = TranscriptTurnSerializer(source="turns", many=True, read_only=True)
    analysis = serializers.SerializerMethodField()
    plan = serializers.SerializerMethodField()

    class Meta(InterviewListSerializer.Meta):
        fields = InterviewListSerializer.Meta.fields + ["evaluation", "transcript", "analysis", "plan"]

    def get_evaluation(self, obj):
        ev = self._evaluation(obj)
        return EvaluationSerializer(ev).data if ev else None

    def get_analysis(self, obj):
        return (obj.agent_state or {}).get("analysis") or {}

    def get_plan(self, obj):
        return [t.get("topic", "") for t in (obj.agent_state or {}).get("plan", [])]


class ExtendInterviewSerializer(serializers.Serializer):
    hours = serializers.IntegerField(min_value=1, max_value=24 * 14, default=settings.INTERVIEW_LINK_TTL_HOURS)
    send_email = serializers.BooleanField(required=False, default=False)


class InterviewCreateSerializer(serializers.Serializer):
    candidate_name = serializers.CharField(max_length=200)
    candidate_email = serializers.EmailField(required=False, allow_blank=True, default="")
    job_title = serializers.CharField(max_length=200)
    jd_text = serializers.CharField(min_length=40)
    cv = serializers.FileField()
    max_questions = serializers.IntegerField(min_value=3, max_value=12, default=6)
    ttl_hours = serializers.IntegerField(min_value=1, max_value=24 * 14, default=settings.INTERVIEW_LINK_TTL_HOURS)
    send_email = serializers.BooleanField(required=False, default=False)

    def validate_cv(self, f):
        if not f.name.lower().endswith(".pdf"):
            raise serializers.ValidationError("CV must be a PDF file.")
        if f.size > settings.CV_MAX_BYTES:
            raise serializers.ValidationError("CV must be smaller than 8 MB.")
        return f
