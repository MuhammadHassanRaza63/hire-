import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone


def cv_upload_path(instance, filename):
    """Store CVs under a random name: no candidate name or original filename on disk."""
    return f"cvs/{uuid.uuid4().hex}.pdf"


class Company(models.Model):
    name = models.CharField(max_length=200)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "companies"

    def __str__(self):
        return self.name


class HRUser(AbstractUser):
    company = models.ForeignKey(Company, null=True, blank=True, on_delete=models.SET_NULL, related_name="users")


class JobPosting(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="jobs")
    title = models.CharField(max_length=200)
    jd_text = models.TextField()
    created_by = models.ForeignKey(HRUser, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.title} ({self.company})"


class Candidate(models.Model):
    job = models.ForeignKey(JobPosting, on_delete=models.CASCADE, related_name="candidates")
    name = models.CharField(max_length=200)
    email = models.EmailField(blank=True)
    cv_file = models.FileField(upload_to=cv_upload_path)
    cv_text = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


@receiver(post_delete, sender=Candidate)
def delete_cv_file(sender, instance, **kwargs):
    """Deleting a candidate must also remove their CV from disk (privacy)."""
    if instance.cv_file:
        instance.cv_file.delete(save=False)


class Interview(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        LIVE = "live", "Live"
        COMPLETED = "completed", "Completed"

    candidate = models.OneToOneField(Candidate, on_delete=models.CASCADE, related_name="interview")
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    expires_at = models.DateTimeField()
    max_questions = models.PositiveSmallIntegerField(default=6)
    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    agent_state = models.JSONField(default=dict, blank=True)  # LangGraph state, lets a call resume
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def is_expired(self):
        return self.status != self.Status.COMPLETED and timezone.now() > self.expires_at

    def __str__(self):
        return f"Interview #{self.pk} - {self.candidate}"


class TranscriptTurn(models.Model):
    class Role(models.TextChoices):
        AI = "ai", "AI"
        CANDIDATE = "candidate", "Candidate"

    interview = models.ForeignKey(Interview, on_delete=models.CASCADE, related_name="turns")
    role = models.CharField(max_length=10, choices=Role.choices)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]


class Evaluation(models.Model):
    class Recommendation(models.TextChoices):
        STRONG_HIRE = "strong_hire", "Strong hire"
        HIRE = "hire", "Hire"
        MAYBE = "maybe", "Maybe"
        NO_HIRE = "no_hire", "No hire"

    interview = models.OneToOneField(Interview, on_delete=models.CASCADE, related_name="evaluation")
    technical_score = models.PositiveSmallIntegerField()
    communication_score = models.PositiveSmallIntegerField()
    recommendation = models.CharField(max_length=12, choices=Recommendation.choices, default=Recommendation.MAYBE)
    strengths = models.JSONField(default=list)
    weak_areas = models.JSONField(default=list)
    topic_breakdown = models.JSONField(default=list)
    summary = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now=True)
