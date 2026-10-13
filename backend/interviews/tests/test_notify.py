"""Phase 1: the candidate link email and the create-interview email option."""
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from interviews.models import Candidate, Company, HRUser, Interview, JobPosting
from interviews.services import notify

LOCMEM = "django.core.mail.backends.locmem.EmailBackend"


def make_interview(email="candidate@example.com"):
    company = Company.objects.create(name="Acme")
    job = JobPosting.objects.create(company=company, title="Backend Engineer", jd_text="jd text")
    candidate = Candidate.objects.create(job=job, name="Sara Khan", email=email, cv_text="cv text")
    return Interview.objects.create(
        candidate=candidate, expires_at=timezone.now() + timedelta(hours=48)
    )


@override_settings(EMAIL_BACKEND=LOCMEM)
class SendInterviewLinkTests(TestCase):
    def test_sends_the_link_to_the_candidate(self):
        interview = make_interview()

        self.assertTrue(notify.send_interview_link(interview))

        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["candidate@example.com"])
        self.assertIn("Backend Engineer", message.subject)
        self.assertIn(f"/interview/{interview.token}", message.body)
        self.assertIn("HirePlus", message.body)

    def test_a_candidate_without_an_address_is_not_emailed(self):
        self.assertFalse(notify.send_interview_link(make_interview(email="")))
        self.assertEqual(len(mail.outbox), 0)

    def test_a_broken_mail_server_reports_false_instead_of_raising(self):
        interview = make_interview()
        with patch.object(notify, "send_mail", side_effect=RuntimeError("smtp is down")):
            self.assertFalse(notify.send_interview_link(interview))
        self.assertEqual(len(mail.outbox), 0)


@override_settings(EMAIL_BACKEND=LOCMEM)
class CreateInterviewEmailTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(name="Acme")
        self.user = HRUser.objects.create_user(
            username="hr", password="pw12345678", company=self.company
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.payload = {
            "candidate_name": "Sara Khan",
            "candidate_email": "sara@example.com",
            "job_title": "Backend Engineer",
            "jd_text": "x" * 60,
            "max_questions": 4,
            "ttl_hours": 48,
        }

    def create_interview(self, **overrides):
        cv = SimpleUploadedFile("cv.pdf", b"%PDF-1.4 placeholder", content_type="application/pdf")
        data = {**self.payload, **overrides, "cv": cv}
        with patch("interviews.views.extract_pdf_text", return_value="cv text " * 20), patch(
            "interviews.views.pipeline.prepare_interview"
        ):
            return self.client.post("/api/interviews/", data, format="multipart")

    def test_emails_the_link_when_the_box_is_ticked(self):
        response = self.create_interview(send_email="true")

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["emailed"])
        self.assertEqual(response.data["email_error"], "")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(response.data["interview_url"], mail.outbox[0].body)

    def test_no_email_when_the_box_is_not_ticked(self):
        response = self.create_interview(send_email="false")

        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.data["emailed"])
        self.assertEqual(len(mail.outbox), 0)

    def test_ticking_the_box_without_an_address_reports_a_reason(self):
        response = self.create_interview(send_email="true", candidate_email="")

        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.data["emailed"])
        self.assertIn("no email address", response.data["email_error"])
        self.assertEqual(len(mail.outbox), 0)
