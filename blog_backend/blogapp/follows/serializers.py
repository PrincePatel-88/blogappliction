from django.contrib.auth import get_user_model
from rest_framework import serializers

from post.models import Post

User = get_user_model()


def display_name(user):
    # Same rule as the post author: full name, or the part of the email before "@"
    if user.first_name or user.last_name:
        return user.get_full_name()
    return user.email.split("@")[0]


# ============================================================
# 1) USER CARD: used in search results and follower/following lists
# ============================================================
class UserCardSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    followers_count = serializers.SerializerMethodField()
    is_following = serializers.SerializerMethodField()
    is_me = serializers.SerializerMethodField()

    class Meta:
        model = User
        # No email and no phone: this data is public
        fields = ["id", "name", "bio", "followers_count", "is_following", "is_me"]
        read_only_fields = fields

    def get_name(self, obj):
        return display_name(obj)

    def get_bio(self, obj):
        profile = getattr(obj, "profile", None)
        return (profile.bio[:120] if profile else "") or ""

    def get_followers_count(self, obj):
        # Use the annotation from the view when present (no extra query)
        if hasattr(obj, "followers_count"):
            return obj.followers_count
        return obj.follower_set.count()

    def get_is_following(self, obj):
        if hasattr(obj, "is_following"):
            return bool(obj.is_following)
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.follower_set.filter(follower=request.user).exists()
        return False

    def get_is_me(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.id == request.user.id)


# ============================================================
# 2) PUBLIC PROFILE: the /users/:id page
# ============================================================
class PublicProfileSerializer(UserCardSerializer):
    following_count = serializers.SerializerMethodField()
    posts_count = serializers.SerializerMethodField()
    joined = serializers.DateTimeField(source="date_joined", read_only=True)

    class Meta(UserCardSerializer.Meta):
        fields = UserCardSerializer.Meta.fields + ["following_count", "posts_count", "joined"]
        read_only_fields = fields

    def get_bio(self, obj):
        # On the full profile page show the whole bio, not the shortened one
        profile = getattr(obj, "profile", None)
        return profile.bio if profile else ""

    def get_following_count(self, obj):
        if hasattr(obj, "following_count"):
            return obj.following_count
        return obj.following_set.count()

    def get_posts_count(self, obj):
        # Only published posts are public
        if hasattr(obj, "posts_count"):
            return obj.posts_count
        return obj.posts.filter(status=Post.Status.PUBLISHED).count()