from django.db.models import Count, Exists, F, OuterRef, Q, Value, BooleanField
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.generics import ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS, AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from accounts.authentication import CookieJWTAuthentication
from accounts.permissions import IsOwnerOrReadOnly
from likes.models import Like  # (NEW)

from .models import Category, Post, Tag
from .serializers import (
    CategorySerializer,
    PostDetailSerializer,
    PostListSerializer,
    PostWriteSerializer,
    TagSerializer,
)

from bookmarks.models import Bookmark




# ============================================================
# 1) OPTIONAL AUTH: don't break guest pages on expired cookies on public pages
# ============================================================
class OptionalCookieJWTAuthentication(CookieJWTAuthentication):
    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except AuthenticationFailed:
            return None


# ============================================================
# 2) PAGINATION
# ============================================================
class PostPagination(PageNumberPagination):
    page_size = 9
    page_size_query_param = "page_size"
    max_page_size = 30


# ============================================================
# 3) (NEW) LIKES ANNOTATE: likes_count + is_liked in a single query
# ============================================================
# ============================================================
# 3) LIKES + COMMENTS ANNOTATE: counts and is_liked in a single query
# ============================================================
def annotate_counts(queryset, user):
    queryset = queryset.annotate(
        # distinct=True: joins must not multiply the counts
        likes_count=Count("likes", distinct=True),
        # only active comments (hidden ones are not counted)
        comments_count=Count("comments", filter=Q(comments__is_active=True), distinct=True),
    )
    if user.is_authenticated:
        is_liked = Exists(Like.objects.filter(post=OuterRef("pk"), user=user))
        is_saved = Exists(Bookmark.objects.filter(post=OuterRef("pk"), user=user))  # NEW
    else:
        is_liked = Value(False, output_field=BooleanField())
        is_saved = Value(False, output_field=BooleanField())  # NEW
    return queryset.annotate(is_liked=is_liked, is_saved=is_saved)

# ============================================================
# 4) FILTER HELPER
# ============================================================
def apply_filters(queryset, params):
    search = params.get("search", "").strip()
    if search:
        queryset = queryset.filter(
            Q(title__icontains=search)
            | Q(excerpt__icontains=search)
            | Q(content__icontains=search)
        )

    category = params.get("category", "").strip()
    if category:
        queryset = queryset.filter(category__slug=category)

    tag = params.get("tag", "").strip()
    if tag:
        queryset = queryset.filter(tags__slug=tag)

    author = params.get("author", "").strip()
    if author.isdigit():
        queryset = queryset.filter(author_id=int(author))

    # Ordering whitelist
    ordering = params.get("ordering", "latest")
    if ordering == "popular":
        queryset = queryset.order_by("-views_count", "-published_at")
    elif ordering == "most_liked":  # (NEW) most liked first
        queryset = queryset.order_by("-likes_count", "-published_at")
    elif ordering == "oldest":
        queryset = queryset.order_by("published_at", "created_at")
    else:
        queryset = queryset.order_by("-published_at", "-created_at")

    return queryset


# ============================================================
# 5) POST VIEWSET
# ============================================================
class PostViewSet(viewsets.ModelViewSet):
    lookup_field = "slug"
    pagination_class = PostPagination
    parser_classes = [JSONParser, MultiPartParser]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_authenticators(self):
        if self.request.method in SAFE_METHODS:
            return [OptionalCookieJWTAuthentication()]
        return super().get_authenticators()

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        if self.action in ("create", "my_posts"):
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsOwnerOrReadOnly()]

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.action in ("create", "update", "partial_update", "destroy"):
            self.throttle_scope = "post_write"
            throttles.append(ScopedRateThrottle())
        return throttles

    def get_serializer_class(self):
        if self.action in ("list", "my_posts"):
            return PostListSerializer
        if self.action == "retrieve":
            return PostDetailSerializer
        return PostWriteSerializer

    def get_queryset(self):
        user = self.request.user
        # (NEW) added likes_count + is_liked directly to the base queryset
        queryset = annotate_counts(
            Post.objects.select_related("author", "category").prefetch_related("tags"),
            user,
        )

        if self.action in ("update", "partial_update", "destroy"):
            return queryset.filter(author=user)

        if self.action == "retrieve":
            if user.is_authenticated:
                return queryset.filter(Q(status=Post.Status.PUBLISHED) | Q(author=user))
            return queryset.filter(status=Post.Status.PUBLISHED)

        return apply_filters(
            queryset.filter(status=Post.Status.PUBLISHED), self.request.query_params
        )

    def retrieve(self, request, *args, **kwargs):
        post = self.get_object()

        if post.author_id != request.user.id and post.status == Post.Status.PUBLISHED:
            Post.objects.filter(pk=post.pk).update(views_count=F("views_count") + 1)
            post.views_count += 1

        serializer = self.get_serializer(post)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = PostWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        post = serializer.save(author=request.user)

        data = PostDetailSerializer(post, context={"request": request}).data
        return Response(data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        post = self.get_object()
        serializer = PostWriteSerializer(post, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        post = serializer.save()

        data = PostDetailSerializer(post, context={"request": request}).data
        return Response(data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="my-posts")
    def my_posts(self, request):
        queryset = annotate_counts(  # (NEW)
            Post.objects.select_related("author", "category").prefetch_related("tags"),
            request.user,
        ).filter(author=request.user)

        status_param = request.query_params.get("status", "")
        if status_param in (Post.Status.DRAFT, Post.Status.PUBLISHED):
            queryset = queryset.filter(status=status_param)

        queryset = apply_filters(queryset, request.query_params)
        queryset = queryset.order_by("-created_at") if "ordering" not in request.query_params else queryset

        page = self.paginate_queryset(queryset)
        serializer = PostListSerializer(page, many=True, context={"request": request})
        return self.get_paginated_response(serializer.data)


# ============================================================
# 6) CATEGORIES and TAGS
# ============================================================
class CategoryListView(ListAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    authentication_classes = [OptionalCookieJWTAuthentication]
    pagination_class = None


class TagListView(ListAPIView):
    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    permission_classes = [AllowAny]
    authentication_classes = [OptionalCookieJWTAuthentication]
    pagination_class = None