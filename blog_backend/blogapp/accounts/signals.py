from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Profile


# ============================================================
# Auto-create Profile as soon as a User is created
# ============================================================
@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_user_profile(sender, instance, created, **kwargs):
    """
    sender   -> which model sent the signal (our User)
    instance -> the user that was just saved
    created  -> True only when the user was created for the FIRST TIME (False on update)
    """
    if created:
        # get_or_create: if a profile already exists for some reason, no duplicate error will occur
        Profile.objects.get_or_create(user=instance)