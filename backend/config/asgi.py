import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django_asgi_app = get_asgi_application()  # must run before importing consumers

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import OriginValidator  # noqa: E402
from django.conf import settings  # noqa: E402

from interviews.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        # Only the HirePlus frontend may open interview sockets (blocks cross-site hijacking).
        "websocket": OriginValidator(
            URLRouter(websocket_urlpatterns),
            settings.CORS_ALLOWED_ORIGINS + [settings.FRONTEND_URL],
        ),
    }
)
