from django.urls import re_path

from .consumers import InterviewConsumer

websocket_urlpatterns = [
    re_path(r"^ws/interview/(?P<token>[0-9a-fA-F-]{36})/$", InterviewConsumer.as_asgi()),
]
