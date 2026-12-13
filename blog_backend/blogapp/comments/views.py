from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.models import Post
from post.views import OptionalCookieJWTAuthentication

from .models import Comment
from .serializers import CommentSerializer, CommentWriteSerializer


# ============================================================
# 1) PAGINATION: how many top-level comments per page
# ============================================================
class CommentPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50


# ============================================================
# 2) POST COMMENTS: list (public) + create (login)
# ============================================================
class PostCommentsView(APIView):
    def get_authenticators(self):
        # Soft auth on GET (so a guest with an expired cookie can still read)
        # Strict auth + CSRF on POST (default class from settings)
        if self.request.method == "GET":
            return [OptionalCookieJWTAuthentication()]
        return super().get_authenticators()

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.request.method == "POST":
            self.throttle_scope = "comment"
            throttles.append(ScopedRateThrottle())
        return throttles

    def _get_post(self, slug):
        # Published posts only. 404 on draft or invalid slug
        return get_object_or_404(Post, slug=slug, status=Post.Status.PUBLISHED)

    def get(self, request, slug):
        post = self._get_post(slug)

        # Only active replies, in a single extra query
        active_replies = Prefetch(
            "replies",
            queryset=Comment.objects.filter(is_active=True).select_related("user"),
            to_attr="active_replies",
        )
        queryset = (
            Comment.objects.filter(post=post, parent__isnull=True, is_active=True)
            .select_related("user")
            .prefetch_related(active_replies)
        )

        paginator = CommentPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = CommentSerializer(page, many=True, context={"request": request})
        response = paginator.get_paginated_response(serializer.data)
        # Total active comments (including replies), for the "N comments" header
        response.data["total_comments"] = Comment.objects.filter(post=post, is_active=True).count()
        return response

    def post(self, request, slug):
        post = self._get_post(slug)

        serializer = CommentWriteSerializer(data=request.data, context={"post": post})
        serializer.is_valid(raise_exception=True)
        # Server decides user and post; values sent by client are ignored
        comment = serializer.save(user=request.user, post=post)

        data = CommentSerializer(comment, context={"request": request}).data
        return Response(data, status=status.HTTP_201_CREATED)


# ============================================================
# 3) SINGLE COMMENT: edit / delete (owner only)
# ============================================================
class CommentDetailView(APIView):
    permission_classes = [IsAuthenticated]  # login + CSRF (default auth class)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "comment"

    def _get_comment(self, request, pk):
        # user=request.user: someone else's comment isn't in the queryset, so returns 404
        return get_object_or_404(
            Comment, pk=pk, user=request.user, is_active=True, post__status=Post.Status.PUBLISHED
        )

    def patch(self, request, pk):
        comment = self._get_comment(request, pk)
        serializer = CommentWriteSerializer(comment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        comment = serializer.save()

        data = CommentSerializer(comment, context={"request": request}).data
        return Response(data, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        comment = self._get_comment(request, pk)
        comment.delete()  # replies are also removed via CASCADE
        return Response(status=status.HTTP_204_NO_CONTENT)