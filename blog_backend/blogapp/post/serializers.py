from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import Category, Post, Tag

User = get_user_model()

MAX_IMAGE_SIZE = 2 * 1024 * 1024  # 2 MB
ALLOWED_IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp")


# ============================================================
# 1) CATEGORY and TAG
# ============================================================
class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "slug"]


# ============================================================
# 2) AUTHOR: only safe info
# ============================================================
class AuthorSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "name"]  # no email on purpose

    def get_name(self, obj):
        return obj.get_full_name() if (obj.first_name or obj.last_name) else obj.email.split("@")[0]


# ============================================================
# 3) POST LIST: light data for cards
# ============================================================
class PostListSerializer(serializers.ModelSerializer):
    author = AuthorSerializer(read_only=True)
    category = CategorySerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    reading_time = serializers.IntegerField(read_only=True)
    likes_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()  

    class Meta:
        model = Post
        fields = [
            "id", "title", "slug", "excerpt", "cover_image",
            "author", "category", "tags",
            "status", "views_count", "reading_time",
            "likes_count", "is_liked", "comments_count",
            "is_saved",
            "created_at", "published_at",
        ]
        read_only_fields = fields

    def get_likes_count(self, obj):
        # Use the annotation from the view when present (no extra query)
        if hasattr(obj, "likes_count"):
            return obj.likes_count
        return obj.likes.count()  # fallback: fresh object after create/update

    def get_is_liked(self, obj):
        if hasattr(obj, "is_liked"):
            return bool(obj.is_liked)
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()
        return False

    def get_comments_count(self, obj):
        if hasattr(obj, "comments_count"):
            return obj.comments_count
        # fallback: only active comments
        return obj.comments.filter(is_active=True).count()

    # NEW
    def get_is_saved(self, obj):
        if hasattr(obj, "is_saved"):
            return bool(obj.is_saved)
        # fallback: fresh object (after create/update), ask the database
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.bookmarks.filter(user=request.user).exists()
        return False


# ============================================================
# 4) POST DETAIL: full post
# ============================================================
class PostDetailSerializer(PostListSerializer):
    is_owner = serializers.SerializerMethodField()

    class Meta(PostListSerializer.Meta):
        fields = PostListSerializer.Meta.fields + ["content", "updated_at", "is_owner"]
        read_only_fields = fields

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.author_id == request.user.id)


# ============================================================
# 5) POST WRITE: create / edit
# ============================================================
class PostWriteSerializer(serializers.ModelSerializer):

    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), required=False, allow_null=True
    )

    tags = serializers.PrimaryKeyRelatedField(
        queryset=Tag.objects.all(), many=True, required=False
    )

    cover_image = serializers.ImageField(required=False, allow_null=True)
    

    class Meta:
        model = Post
        fields = ["title", "excerpt", "content", "cover_image", "category", "tags", "status"]



    def validate_title(self, value):
        value = value.strip()
        if len(value) < 5:
            raise serializers.ValidationError("Title must be at least 5 characters long.")
        return value

    def validate_content(self, value):
        value = value.strip()
        if len(value) < 20:
            raise serializers.ValidationError("Content must be at least 20 characters long.")
        return value

    def validate_excerpt(self, value):
        return value.strip()

    def validate_tags(self, value):
        if len(value) > 5:
            raise serializers.ValidationError("A post can have at most 5 tags.")
        return value

    def validate_cover_image(self, value):
        if value is None:
            return value
        if value.size > MAX_IMAGE_SIZE:
            raise serializers.ValidationError("Image must be smaller than 2 MB.")
        content_type = getattr(value, "content_type", "")
        if content_type not in ALLOWED_IMAGE_TYPES:
            raise serializers.ValidationError("Only JPG, PNG, or WEBP images are allowed.")
        return value

    def create(self, validated_data):
        tags = validated_data.pop("tags", [])
        post = Post.objects.create(**validated_data)
        post.tags.set(tags)
        return post

    def update(self, instance, validated_data):
        tags = validated_data.pop("tags", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        if tags is not None:
            instance.tags.set(tags)
        return instance