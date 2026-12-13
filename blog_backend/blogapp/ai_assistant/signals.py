import logging
import threading

from django.db import transaction
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from post.models import Post

from .vectorstore import delete_post, index_post

logger = logging.getLogger(__name__)


def _run_in_background(func, *args):
    """Run work without blocking the request. Log errors only, do not crash."""

    def runner():
        try:
            func(*args)
        except Exception:
            logger.exception("AI index update failed (does not affect post save)")

    threading.Thread(target=runner, daemon=True).start()


def _index_by_id(post_id):
    # Fetch a fresh object inside the thread in case the post changed or was deleted meanwhile
    post = (
        Post.objects.select_related("category").filter(pk=post_id).first()
    )
    if post is None:
        delete_post(post_id)
        return
    index_post(post)  # indexes if published, or only removes the old index if draft


@receiver(post_save, sender=Post)
def on_post_saved(sender, instance, **kwargs):
    # Run only after commit (no index is created if the transaction rolls back)
    transaction.on_commit(lambda: _run_in_background(_index_by_id, instance.pk))


@receiver(post_delete, sender=Post)
def on_post_deleted(sender, instance, **kwargs):
    transaction.on_commit(lambda: _run_in_background(delete_post, instance.pk))