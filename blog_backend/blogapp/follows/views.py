from django.contrib.auth import get_user_model
from django.db.models import Count, Exists, OuterRef, Q, Value, BooleanField
from django.db.models.functions import Concat
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.models import Post
from post.serializers import PostListSerializer
from post.views import OptionalCookieJWTAuthentication, annotate_counts

from .models import Follow
from .serializers import PublicProfileSerializer, UserCardSerializer

User = get_user_model()


class UserPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class PostsPagination(PageNumberPagination):
    page_size = 9  # same as Home
    page_size_query_param = "page_size"
    max_page_size = 30


# ============================================================
# HELPERS
# ============================================================
def annotate_users(queryset, viewer):
    """Add followers_count / following_count / posts_count / is_following in one query."""
    queryset = queryset.select_related("profile").annotate(
        followers_count=Count("follower_set", distinct=True),
        following_count=Count("following_set", distinct=True),
        posts_count=Count("posts", filter=Q(posts__status=Post.Status.PUBLISHED), distinct=True),
    )
    if viewer.is_authenticated:
        is_following = Exists(Follow.objects.filter(follower=viewer, following=OuterRef("pk")))
    else:
        is_following = Value(False, output_field=BooleanField())
    return queryset.annotate(is_following=is_following)


def active_users():
    return User.objects.filter(is_active=True)


class PublicReadMixin:
    """GET endpoints: expired cookie must not break a public page."""

    authentication_classes = [OptionalCookieJWTAuthentication]
    permission_classes = [AllowAny]


# ============================================================
# 1) SEARCH
# ============================================================
class UserSearchView(APIView):
    # Login required. Default CookieJWTAuthentication is used (no soft auth here).
    permission_classes = [IsAuthenticated]

    def get(self, request):
        query = request.query_params.get("q", "").strip()[:50]
        if len(query) < 2:
            return Response({"count": 0, "next": None, "previous": None, "results": []})

        # Match on names and the part of the email before "@" only. Never expose or match full emails.
        queryset = active_users().annotate(
            full_name=Concat("first_name", Value(" "), "last_name")
        ).filter(
            Q(full_name__icontains=query) | Q(email__istartswith=query)
        )

        # Do not show the logged-in user in their own search results
        # (request.user is always authenticated here, so no extra check is needed)
        queryset = queryset.exclude(pk=request.user.pk)

        queryset = annotate_users(queryset, request.user).order_by("-followers_count", "id")

        paginator = UserPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        data = UserCardSerializer(page, many=True, context={"request": request}).data
        return paginator.get_paginated_response(data)


# ============================================================
# 2) PUBLIC PROFILE
# ============================================================
class UserProfileView(PublicReadMixin, APIView):
    def get(self, request, pk):
        user = get_object_or_404(annotate_users(active_users(), request.user), pk=pk)
        return Response(PublicProfileSerializer(user, context={"request": request}).data)


# ============================================================
# 3) USER'S PUBLISHED POSTS
# ============================================================
class UserPostsView(PublicReadMixin, APIView):
    def get(self, request, pk):
        user = get_object_or_404(active_users(), pk=pk)
        queryset = annotate_counts(
            Post.objects.select_related("author", "category").prefetch_related("tags"),
            request.user,
        ).filter(author=user, status=Post.Status.PUBLISHED).order_by("-published_at", "-created_at")

        paginator = PostsPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        data = PostListSerializer(page, many=True, context={"request": request}).data
        return paginator.get_paginated_response(data)


# ============================================================
# 4) FOLLOWERS / FOLLOWING LISTS
# ============================================================
class FollowListView(PublicReadMixin, APIView):
    direction = None  # "followers" or "following" (set in urls.py)

    def get(self, request, pk):
        user = get_object_or_404(active_users(), pk=pk)

        if self.direction == "followers":
            ids = Follow.objects.filter(following=user).order_by("-created_at").values_list("follower_id", flat=True)
        else:
            ids = Follow.objects.filter(follower=user).order_by("-created_at").values_list("following_id", flat=True)

        # Keep the "newest follow first" order while loading users in one query
        ordered_ids = list(ids)
        users = annotate_users(active_users().filter(pk__in=ordered_ids), request.user)
        by_id = {u.id: u for u in users}
        ordered = [by_id[i] for i in ordered_ids if i in by_id]

        paginator = UserPagination()
        page = paginator.paginate_queryset(ordered, request, view=self)
        data = UserCardSerializer(page, many=True, context={"request": request}).data
        return paginator.get_paginated_response(data)


# ============================================================
# 5) FOLLOW / UNFOLLOW (login + CSRF)
# ============================================================
class FollowToggleView(APIView):
    permission_classes = [IsAuthenticated]  # default auth class also checks CSRF on POST/DELETE
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "follow"

    def _payload(self, target, viewer):
        return {
            "followers_count": Follow.objects.filter(following=target).count(),
            "is_following": Follow.objects.filter(follower=viewer, following=target).exists(),
        }

    def post(self, request, pk):
        target = get_object_or_404(active_users(), pk=pk)
        if target.pk == request.user.pk:
            return Response({"detail": "You cannot follow yourself."}, status=status.HTTP_400_BAD_REQUEST)
        # follower is ALWAYS the logged-in user (from the cookie), never from the client
        Follow.objects.get_or_create(follower=request.user, following=target)
        return Response(self._payload(target, request.user))

    def delete(self, request, pk):
        target = get_object_or_404(active_users(), pk=pk)
        Follow.objects.filter(follower=request.user, following=target).delete()
        return Response(self._payload(target, request.user))