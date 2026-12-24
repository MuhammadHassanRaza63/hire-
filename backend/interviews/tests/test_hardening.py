"""Security, privacy, reliability and HR-feature tests."""
import io
import shutil
import tempfile
from datetime import timedelta
from unittest.mock import AsyncMock, patch

from asgiref.sync import async_to_sync
from django.core import mail
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from agent import nodes
from interviews.models import Candidate, Company, HRUser, Interview, JobPosting
from interviews.services import speech
from interviews.services.cv_parser import CVParseError, extract_pdf_text

LOCMEM = "django.core.mail.backends.locmem.EmailBackend"


def make_interview(company=None, email="sara@example.com", **kwargs):
    company = company or Company.objects.create(name="Acme")
    job = JobPosting.objects.create(company=company, title="Backend Engineer", jd_text="jd text")
    candidate = Candidate.objects.create(job=job, name="Sara Khan", email=email, cv_text="cv text")
    kwargs.setdefault("expires_at", timezone.now() + timedelta(hours=48))
    return Interview.objects.create(candidate=candidate, **kwargs)


# --------------------------------------------------------------------------- speech helpers
class ChunkTextTests(TestCase):
    def test_short_text_is_one_chunk(self):
        self.assertEqual(speech.chunk_text_for_tts("  Hello   there. "), ["Hello there."])

    def test_empty_text_has_no_chunks(self):
        self.assertEqual(speech.chunk_text_for_tts(""), [])
        self.assertEqual(speech.chunk_text_for_tts(None), [])

    def test_splits_on_sentence_boundaries_and_keeps_every_word(self):
        text = " ".join(f"This is sentence number {i} of the reply." for i in range(12))
        chunks = speech.chunk_text_for_tts(text, max_chars=120)
        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(len(c) <= 120 for c in chunks))
        self.assertTrue(all(c.endswith(".") for c in chunks))
        self.assertEqual(" ".join(chunks), text)

    def test_a_very_long_sentence_is_split_without_breaking_words(self):
        text = "word " * 200
        chunks = speech.chunk_text_for_tts(text, max_chars=50)
        self.assertTrue(all(len(c) <= 50 for c in chunks))
        self.assertEqual(" ".join(chunks).split(), text.split())


class SttPromptTests(TestCase):
    def test_includes_title_and_skills(self):
        prompt = speech.stt_prompt({
            "job_title": "ML Engineer",
            "analysis": {"required_skills": ["PyTorch", "Kubernetes"], "matched_skills": ["PyTorch"]},
        })
        self.assertIn("ML Engineer", prompt)
        self.assertIn("PyTorch, Kubernetes", prompt)
        self.assertEqual(prompt.count("PyTorch"), 1)

    def test_empty_state_gives_empty_prompt(self):
        self.assertEqual(speech.stt_prompt({}), "")


class SynthesizeRetryTests(TestCase):
    def test_retries_once_then_succeeds(self):
        with patch.object(speech, "_synthesize_once", AsyncMock(side_effect=[RuntimeError("x"), b"mp3"])) as m:
            self.assertEqual(async_to_sync(speech.synthesize)("Hello"), b"mp3")
        self.assertEqual(m.await_count, 2)

    def test_raises_after_two_failures(self):
        with patch.object(speech, "_synthesize_once", AsyncMock(side_effect=RuntimeError("down"))):
            with self.assertRaises(RuntimeError):
                async_to_sync(speech.synthesize)("Hello")


# --------------------------------------------------------------------------- CV validation
class CVParserTests(TestCase):
    def test_rejects_a_file_that_is_not_really_a_pdf(self):
        fake = io.BytesIO(b"MZ\x90\x00 this is an exe renamed to cv.pdf")
        with self.assertRaisesMessage(CVParseError, "not a PDF"):
            extract_pdf_text(fake)

    def test_rejects_garbage_after_a_pdf_header(self):
        with self.assertRaises(CVParseError):
            extract_pdf_text(io.BytesIO(b"%PDF-1.4 not really a pdf"))


# --------------------------------------------------------------------------- privacy
class CVFileCleanupTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)

    def _candidate_with_cv(self, created_days_ago=0):
        interview = make_interview()
        candidate = interview.candidate
        candidate.cv_file.save("Sara Khan CV.pdf", ContentFile(b"%PDF-1.4 data"))
        if created_days_ago:
            Candidate.objects.filter(pk=candidate.pk).update(
                created_at=timezone.now() - timedelta(days=created_days_ago)
            )
        return candidate

    def test_cv_is_stored_under_a_random_name(self):
        candidate = self._candidate_with_cv()
        self.assertNotIn("Sara", candidate.cv_file.name)
        self.assertTrue(candidate.cv_file.name.startswith("cvs/"))

    def test_deleting_a_candidate_removes_the_cv_file(self):
        candidate = self._candidate_with_cv()
        storage, name = candidate.cv_file.storage, candidate.cv_file.name
        self.assertTrue(storage.exists(name))
        candidate.delete()
        self.assertFalse(storage.exists(name))

    def test_purge_deletes_only_old_candidates(self):
        old = self._candidate_with_cv(created_days_ago=400)
        fresh = self._candidate_with_cv()
        storage, old_name = old.cv_file.storage, old.cv_file.name

        call_command("purge_old_data", "--days", "180", stdout=io.StringIO())

        self.assertFalse(Candidate.objects.filter(pk=old.pk).exists())
        self.assertFalse(Interview.objects.filter(candidate_id=old.pk).exists())
        self.assertFalse(storage.exists(old_name))
        self.assertTrue(Candidate.objects.filter(pk=fresh.pk).exists())

    def test_purge_dry_run_deletes_nothing(self):
        old = self._candidate_with_cv(created_days_ago=400)
        out = io.StringIO()
        call_command("purge_old_data", "--days", "180", "--dry-run", stdout=out)
        self.assertIn("1 candidate", out.getvalue())
        self.assertTrue(Candidate.objects.filter(pk=old.pk).exists())


# --------------------------------------------------------------------------- throttling
class LoginThrottleTests(TestCase):
    def setUp(self):
        cache.clear()
        HRUser.objects.create_user(username="hr", password="pw12345678")

    def tearDown(self):
        cache.clear()

    def test_repeated_logins_are_throttled(self):
        client = APIClient()
        rates = {**ScopedRateThrottle.THROTTLE_RATES, "auth": "3/min"}
        with patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
            codes = [
                client.post("/api/auth/login/", {"username": "hr", "password": "wrong"}).status_code
                for _ in range(4)
            ]
        self.assertEqual(codes[:3], [400, 400, 400])
        self.assertEqual(codes[3], 429)


class RegisterPasswordTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_common_passwords_are_rejected(self):
        response = APIClient().post("/api/auth/register/", {
            "username": "newhr", "email": "hr@example.com", "password": "password123",
            "company_name": "Acme",
        })
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)


# --------------------------------------------------------------------------- extend expiry
@override_settings(EMAIL_BACKEND=LOCMEM)
class ExtendInterviewTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = Company.objects.create(name="Acme")
        self.user = HRUser.objects.create_user(username="hr", password="pw12345678", company=self.company)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_an_expired_link_is_reopened_from_now(self):
        iv = make_interview(self.company, expires_at=timezone.now() - timedelta(days=3))
        response = self.client.post(f"/api/interviews/{iv.pk}/extend/", {"hours": 24}, format="json")

        self.assertEqual(response.status_code, 200)
        iv.refresh_from_db()
        self.assertFalse(iv.is_expired)
        self.assertAlmostEqual(
            (iv.expires_at - timezone.now()).total_seconds(), 24 * 3600, delta=60
        )

    def test_a_valid_link_is_pushed_further_out(self):
        original = timezone.now() + timedelta(hours=10)
        iv = make_interview(self.company, expires_at=original)
        self.client.post(f"/api/interviews/{iv.pk}/extend/", {"hours": 24}, format="json")
        iv.refresh_from_db()
        self.assertEqual(iv.expires_at, original + timedelta(hours=24))

    def test_can_resend_the_email(self):
        iv = make_interview(self.company)
        response = self.client.post(
            f"/api/interviews/{iv.pk}/extend/", {"hours": 24, "send_email": True}, format="json"
        )
        self.assertTrue(response.data["emailed"])
        self.assertEqual(len(mail.outbox), 1)

    def test_completed_interviews_cannot_be_extended(self):
        iv = make_interview(self.company, status=Interview.Status.COMPLETED)
        response = self.client.post(f"/api/interviews/{iv.pk}/extend/", {"hours": 24}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_other_companies_interviews_are_not_found(self):
        iv = make_interview(Company.objects.create(name="Other"))
        response = self.client.post(f"/api/interviews/{iv.pk}/extend/", {"hours": 24}, format="json")
        self.assertEqual(response.status_code, 404)


# --------------------------------------------------------------------------- agent resilience
PLAN = [
    {"topic": "Python", "focus": "depth", "opening_question": "What have you built with Python?"},
    {"topic": "SQL", "focus": "depth", "opening_question": "How do you tune a slow query?"},
]


def base_state(**extra):
    state = {
        "candidate_name": "Sara Khan", "job_title": "Backend Engineer", "plan": PLAN,
        "topic_idx": 0, "followups": 0, "clarifies": 0, "transcript": [], "turn_notes": [],
        "max_minutes": 20, "elapsed_seconds": 0, "phase": "interview",
    }
    state.update(extra)
    return state


class AgentFallbackTests(TestCase):
    def test_ask_question_falls_back_to_the_planned_question(self):
        with patch.object(nodes, "chat", AsyncMock(side_effect=RuntimeError("LLM down"))):
            out = async_to_sync(nodes.ask_question)(base_state())
        self.assertIn("What have you built with Python?", out["reply"])
        self.assertIn("Sara", out["reply"])
        self.assertEqual(out["transcript"][-1], {"role": "ai", "text": out["reply"]})

    def test_wrap_up_falls_back_to_a_standard_closing(self):
        with patch.object(nodes, "chat", AsyncMock(side_effect=RuntimeError("LLM down"))):
            out = async_to_sync(nodes.wrap_up)(base_state())
        self.assertEqual(out["phase"], "done")
        self.assertIn("Thank you", out["reply"])

    def test_decide_moves_on_when_the_llm_fails(self):
        with patch.object(nodes, "chat_json", AsyncMock(side_effect=RuntimeError("LLM down"))):
            out = async_to_sync(nodes.decide)(base_state(candidate_input="I used Django."))
        self.assertEqual(out["action"], "next")


class AgentGuardrailTests(TestCase):
    def _decide(self, data, **state):
        with patch.object(nodes, "chat_json", AsyncMock(return_value=data)):
            return async_to_sync(nodes.decide)(base_state(candidate_input="An answer.", **state))

    def test_followups_are_capped(self):
        out = self._decide({"action": "followup", "spoken_reply": "Tell me more."}, followups=99)
        self.assertEqual(out["action"], "next")

    def test_last_topic_wraps_up(self):
        out = self._decide({"action": "next"}, topic_idx=1)
        self.assertEqual(out["action"], "wrap_up")

    def test_time_limit_forces_wrap_up(self):
        out = self._decide({"action": "followup", "spoken_reply": "More?"}, elapsed_seconds=20 * 60)
        self.assertEqual(out["action"], "wrap_up")

    def test_unknown_action_is_treated_as_next(self):
        out = self._decide({"action": "hack_the_planet"})
        self.assertEqual(out["action"], "next")
