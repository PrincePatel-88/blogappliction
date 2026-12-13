from django.shortcuts import get_object_or_404
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.models import Post
from post.serializers import PostListSerializer
from post.views import annotate_counts

from .models import Bookmark


class SavedPagination(PageNumberPagination):
    page_size = 9  # same as Home
    page_size_query_param = "page_size"
    max_page_size = 30


# ============================================================
# 1) SAVE / UNSAVE
# ============================================================
class SaveToggleView(APIView):
    permission_classes = [IsAuthenticated]  # login + CSRF (default auth class)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "bookmark"             # 60/min from settings

    def _get_post(self, slug):
        # Only published posts can be saved. Drafts and unknown slugs give 404.
        return get_object_or_404(Post, slug=slug, status=Post.Status.PUBLISHED)

    def post(self, request, slug):
        post = self._get_post(slug)
        # user is ALWAYS the logged-in user (from the cookie), never from the client
        Bookmark.objects.get_or_create(user=request.user, post=post)
        return Response({"is_saved": True})

    def delete(self, request, slug):
        post = self._get_post(slug)
        Bookmark.objects.filter(user=request.user, post=post).delete()
        return Response({"is_saved": False})


# ============================================================
# 2) MY SAVED POSTS
# ============================================================
class SavedListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # Only MY bookmarks, only published posts, most recently saved first
        post_ids = Bookmark.objects.filter(
            user=request.user, post__status=Post.Status.PUBLISHED
        ).order_by("-created_at").values_list("post_id", flat=True)
        ordered_ids = list(post_ids)

        posts = annotate_counts(
            Post.objects.select_related("author", "category").prefetch_related("tags"),
            request.user,
        ).filter(pk__in=ordered_ids)

        # Keep the "recently saved first" order while loading posts in one query
        by_id = {p.id: p for p in posts}
        ordered = [by_id[i] for i in ordered_ids if i in by_id]

        paginator = SavedPagination()
        page = paginator.paginate_queryset(ordered, request, view=self)
        data = PostListSerializer(page, many=True, context={"request": request}).data
        return paginator.get_paginated_response(data)