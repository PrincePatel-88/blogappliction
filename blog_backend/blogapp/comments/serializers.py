from rest_framework import serializers

from post.serializers import AuthorSerializer

from .models import Comment

MAX_BODY = 1000  # TextField max_length is not enforced at the DB level, so we enforce it here


# ============================================================
# 1) READ: display comment
# ============================================================
class CommentSerializer(serializers.ModelSerializer):
    user = AuthorSerializer(read_only=True)        # only id + name, no email
    replies = serializers.SerializerMethodField()  # only active replies
    is_owner = serializers.SerializerMethodField()
    is_edited = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = [
            "id", "body", "user", "parent", "replies",
            "is_owner", "is_edited", "created_at", "updated_at",
        ]
        read_only_fields = fields

    def get_replies(self, obj):
        # Replies to replies are not allowed, so no need to show nested replies inside replies
        if obj.parent_id is not None:
            return []
        # Use prefetched active_replies from the view if available, otherwise query the DB
        replies = getattr(obj, "active_replies", None)
        if replies is None:
            replies = obj.replies.filter(is_active=True).select_related("user")
        return CommentSerializer(replies, many=True, context=self.context).data

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.user_id == request.user.id)

    def get_is_edited(self, obj):
        # Marked as "edited" only if difference is greater than 1 second (both timestamps are nearly equal on creation)
        return (obj.updated_at - obj.created_at).total_seconds() > 1


# ============================================================
# 2) WRITE: create / edit
# ============================================================
class CommentWriteSerializer(serializers.ModelSerializer):
    # parent comes by id (only on create). queryset limited to active comments
    parent = serializers.PrimaryKeyRelatedField(
        queryset=Comment.objects.filter(is_active=True), required=False, allow_null=True
    )

    class Meta:
        model = Comment
        # user, post, is_active omitted intentionally: client cannot set them
        fields = ["body", "parent"]

    def validate_body(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Comment cannot be empty.")
        if len(value) > MAX_BODY:
            raise serializers.ValidationError(f"Comment must be less than {MAX_BODY} characters.")
        return value

    def validate(self, attrs):
        # Changing parent is not allowed when editing (instance exists)
        if self.instance is not None:
            attrs.pop("parent", None)
            return attrs

        parent = attrs.get("parent")
        post = self.context.get("post")  # provided in serializer context by the view

        if parent is not None:
            if parent.post_id != post.id:
                raise serializers.ValidationError({"parent": "This comment does not belong to this post."})
            if parent.parent_id is not None:
                raise serializers.ValidationError({"parent": "Reply to a reply is not allowed."})
        return attrs