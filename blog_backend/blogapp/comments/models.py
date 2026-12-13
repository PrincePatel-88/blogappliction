from django.conf import settings
from django.db import models


class Comment(models.Model):
    # Who made the comment
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,      # if user is deleted, their comments are also deleted
        related_name="comments",       # user.comments.all()
    )

    # On which post ("post.Post" string: avoids circular imports)
    post = models.ForeignKey(
        "post.Post",
        on_delete=models.CASCADE,      # if post is deleted, its comments are also deleted
        related_name="comments",       # post.comments.count()
    )

    # For replies: None = normal comment, a comment's id = reply to it
    parent = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,      # if parent is deleted, its replies are also deleted
        null=True,
        blank=True,
        related_name="replies",        # comment.replies.all()
    )

    body = models.TextField(max_length=1000)
    is_active = models.BooleanField(default=True)  # False = hidden (admin moderation)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]  # oldest first: keeps the conversation flowing naturally when reading
        indexes = [
            models.Index(fields=["post", "parent", "created_at"]),  # speeds up post comments
            models.Index(fields=["user", "-created_at"]),           # speeds up "my comments"
        ]

    def clean(self):
        # Only 1 level of reply: reply to a reply is not allowed
        from django.core.exceptions import ValidationError

        if self.parent_id:
            if self.parent.parent_id:
                raise ValidationError("Reply to a reply is not allowed.")
            if self.parent.post_id != self.post_id:
                raise ValidationError("Reply must belong to the same post as the parent comment.")

    def __str__(self):
        return f"{self.user.email}: {self.body[:30]}"