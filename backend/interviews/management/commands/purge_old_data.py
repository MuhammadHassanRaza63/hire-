"""Delete candidate data older than the retention window.

    python manage.py purge_old_data                # uses DATA_RETENTION_DAYS (default 180)
    python manage.py purge_old_data --days 90
    python manage.py purge_old_data --dry-run

Deleting a Candidate cascades to its interview, transcript and evaluation, and the
post_delete signal removes the CV file from disk. Run it daily from cron / a scheduler.
"""
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from interviews.models import Candidate


class Command(BaseCommand):
    help = "Delete candidates (CV, transcript, report) older than the retention period."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=settings.DATA_RETENTION_DAYS)
        parser.add_argument("--dry-run", action="store_true", help="Only report what would be deleted.")

    def handle(self, *args, days, dry_run, **options):
        if days < 1:
            raise CommandError("--days must be at least 1.")
        cutoff = timezone.now() - timedelta(days=days)
        old = Candidate.objects.filter(created_at__lt=cutoff)
        count = old.count()

        if dry_run:
            self.stdout.write(f"{count} candidate(s) older than {days} days would be deleted.")
            return

        # Delete one by one so the post_delete signal removes each CV file.
        for candidate in list(old):
            candidate.delete()
        self.stdout.write(self.style.SUCCESS(f"Deleted {count} candidate(s) older than {days} days."))
