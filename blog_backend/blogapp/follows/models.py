from django.conf import settings
from django.db import models
from django.db.models import F, Q


class Follow(models.Model):
    # The user who clicks "Follow"
    follower = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="following_set",   # user.following_set = rows where this user follows someone
    )

    # The user who is being followed
    following = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="follower_set",    # user.follower_set = rows where someone follows this user
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]  # newest first
        constraints = [
            # One user can follow another user only once
            models.UniqueConstraint(fields=["follower", "following"], name="unique_follow"),
            # Nobody can follow themselves (enforced by the database)
            models.CheckConstraint(condition=~Q(follower=F("following")), name="no_self_follow"),
        ]
        indexes = [
            models.Index(fields=["following", "-created_at"]),  # "who follows X" is fast
            models.Index(fields=["follower", "-created_at"]),   # "whom does X follow" is fast
        ]

    def __str__(self):
        return f"{self.follower.email} follows {self.following.email}"