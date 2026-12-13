from django.conf import settings
from django.db import models


class Bookmark(models.Model):
    # Who saved the post
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,        # user deleted -> their bookmarks deleted
        related_name="bookmarks",        # user.bookmarks.all()
    )

    # Which post was saved ("post.Post" string avoids a circular import)
    post = models.ForeignKey(
        "post.Post",
        on_delete=models.CASCADE,        # post deleted -> bookmarks of it deleted
        related_name="bookmarks",        # post.bookmarks.count()
    )

    created_at = models.DateTimeField(auto_now_add=True)  # when it was saved (used for ordering)

    class Meta:
        ordering = ["-created_at"]  # recently saved first
        constraints = [
            # One user can save a post only once (enforced by the database)
            models.UniqueConstraint(fields=["user", "post"], name="unique_user_post_bookmark"),
        ]
        indexes = [
            models.Index(fields=["user", "-created_at"]),  # "my saved posts" is fast
        ]

    def __str__(self):
        return f"{self.user.email} saved {self.post.title}"