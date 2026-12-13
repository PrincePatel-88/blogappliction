from django.urls import path

from .views import LikeToggleView

app_name = "likes"

urlpatterns = [
    # POST: like, DELETE: unlike
    path("posts/<slug:slug>/like/", LikeToggleView.as_view(), name="toggle"),
]