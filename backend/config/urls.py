"""Root URL configuration for VecLiteRAG."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from analytics.views import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthCheckView.as_view(), name="api-health"),
    path("api/v1/accounts/", include("accounts.urls")),
    path("api/v1/documents/", include("documents.urls")),
    path("api/v1/rag/", include("rag_engine.urls")),
    path("api/v1/optimizer/", include("optimizer.urls")),
    path("api/v1/analytics/", include("analytics.urls")),
    path("api/v1/chat/", include("chat.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
