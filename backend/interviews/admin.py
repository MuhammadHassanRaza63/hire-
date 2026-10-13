from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Candidate, Company, Evaluation, HRUser, Interview, JobPosting, TranscriptTurn


@admin.register(HRUser)
class HRUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("Company", {"fields": ("company",)}),)


admin.site.register(Company)
admin.site.register(JobPosting)
admin.site.register(Candidate)
admin.site.register(Interview)
admin.site.register(TranscriptTurn)
admin.site.register(Evaluation)
