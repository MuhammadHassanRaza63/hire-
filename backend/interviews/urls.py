from django.urls import path

from . import views

urlpatterns = [
    path("auth/register/", views.RegisterView.as_view()),
    path("auth/login/", views.LoginView.as_view()),
    path("auth/me/", views.MeView.as_view()),
    path("jobs/", views.JobListView.as_view()),
    path("interviews/", views.InterviewListCreateView.as_view()),
    path("interviews/<int:pk>/", views.InterviewDetailView.as_view()),
    path("interviews/<int:pk>/evaluate/", views.EvaluateInterviewView.as_view()),
    path("interviews/<int:pk>/extend/", views.ExtendInterviewView.as_view()),
    path("public/interview/<uuid:token>/", views.PublicInterviewView.as_view()),
]
