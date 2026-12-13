from django.db import models

# Create your models here.
from django.conf import settings
from django.db import models


class Like(models.Model):
    # Who liked the post
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,      # if user is deleted, their likes are also deleted
        related_name="likes",          # user.likes.all()
    )

    # Which post was liked ("post.Post" string: avoids importing another app)
    post = models.ForeignKey(
        "post.Post",
        on_delete=models.CASCADE,      # if post is deleted, its likes are also deleted
        related_name="likes",          # post.likes.count()
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]  # newest likes first
        constraints = [
            # DB-level rule: a (user, post) pair only once. Duplicate likes are impossible
            models.UniqueConstraint(fields=["user", "post"], name="unique_user_post_like"),
        ]
        indexes = [
            models.Index(fields=["post", "-created_at"]),  # speeds up counting post likes
            models.Index(fields=["user", "-created_at"]),  # speeds up "my liked posts"
        ]

    def __str__(self):
        return f"{self.user.email} likes {self.post.title}"