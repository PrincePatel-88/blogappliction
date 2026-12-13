from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.models import Post

from .models import Like


class LikeToggleView(APIView):
    permission_classes = [IsAuthenticated]   # login required (default auth class also checks CSRF)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "like"                  # 60/min in settings

    def _get_post(self, slug):
        # Published posts only. 404 on draft or invalid slug
        return get_object_or_404(Post, slug=slug, status=Post.Status.PUBLISHED)

    def _payload(self, post, user):
        # Always fetch a fresh count from the DB
        return {
            "likes_count": post.likes.count(),
            "is_liked": Like.objects.filter(post=post, user=user).exists(),
        }

    def post(self, request, slug):
        """Like the post. No error even if already liked."""
        post = self._get_post(slug)
        # get_or_create: avoids duplicates. UniqueConstraint also protects against race conditions
        Like.objects.get_or_create(post=post, user=request.user)
        return Response(self._payload(post, request.user), status=status.HTTP_200_OK)

    def delete(self, request, slug):
        """Unlike the post. No error even if it wasn't liked."""
        post = self._get_post(slug)
        Like.objects.filter(post=post, user=request.user).delete()
        return Response(self._payload(post, request.user), status=status.HTTP_200_OK)