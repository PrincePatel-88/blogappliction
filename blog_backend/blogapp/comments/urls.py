from django.urls import path

from .views import CommentDetailView, PostCommentsView

app_name = "comments"

urlpatterns = [
    # GET: list of comments (public), POST: new comment or reply (login required)
    # <str:slug>: Hindi (unicode) slugs are also supported
    path("posts/<str:slug>/comments/", PostCommentsView.as_view(), name="post-comments"),
    # PATCH: edit, DELETE: remove (owner only)
    path("comments/<int:pk>/", CommentDetailView.as_view(), name="detail"),
]