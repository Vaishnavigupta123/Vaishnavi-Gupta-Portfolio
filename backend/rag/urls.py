from django.urls import path

from .views import (
    AskView,
    DocumentChunksView,
    DocumentDetailView,
    DocumentListView,
    DocumentUploadView,
    HealthView,
    SearchView,
)

urlpatterns = [
    path("health/", HealthView.as_view(), name="rag-health"),
    path("documents/", DocumentListView.as_view(), name="rag-documents"),
    path("documents/upload/", DocumentUploadView.as_view(), name="rag-upload"),
    path("documents/<uuid:pk>/", DocumentDetailView.as_view(), name="rag-document"),
    path("documents/<uuid:pk>/chunks/", DocumentChunksView.as_view(), name="rag-chunks"),
    path("search/", SearchView.as_view(), name="rag-search"),
    path("ask/", AskView.as_view(), name="rag-ask"),
]
