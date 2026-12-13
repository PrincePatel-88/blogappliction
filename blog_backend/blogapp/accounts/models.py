from django.conf import settings
from django.contrib.auth.models import (
    AbstractBaseUser,
    BaseUserManager,
    PermissionsMixin,
)
from django.db import models
from django.utils import timezone


# ===========================================================
# 1) USER MANAGER: This is where users and superusers are created.
# ============================================================
class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        """Internal helper: user banane ka common logic."""
        if not email:
            raise ValueError("Email dena zaroori hai.")

       # Convert the email to lowercase so that 'a@x.com' and 'A@x.com' are not treated as different users.
        email = self.normalize_email(email).lower()

        user = self.model(email=email, **extra_fields)
        user.set_password(password) # Passwords are saved in hashed form, not as plain text
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        """Normal user: na staff, na superuser."""
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        """Admin user: `python manage.py createsuperuser` yahi use karta hai."""
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser ke liye is_staff=True hona chahiye.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser ke liye is_superuser=True hona chahiye.")

        return self._create_user(email, password, **extra_fields)


# ============================================================
# 2) CUSTOM USER: A user who logs in via email
# ============================================================
class User(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(unique=True, max_length=255) # Unique = Only one account per email
    first_name = models.CharField(max_length=50, blank=True)
    last_name = models.CharField(max_length=50, blank=True)

    is_active = models.BooleanField(default=True)   # If you do this false , the user will not be able to log in.
    is_staff = models.BooleanField(default=False)   # If true, the Django admin panel can be accessed.
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()  # Attached the manager mentioned above.

    USERNAME_FIELD = "email"   # The email will be used for login.
    REQUIRED_FIELDS = []       # createsuperuser will ask for nothing other than an email and password.

    class Meta:
        ordering = ["-date_joined"]  # New users will appear first

    def save(self, *args, **kwargs):
        # Extra safety: Regardless of the entry point—whether via the admin panel or any other route—ensure that the email address is always saved in lowercase.
        self.email = self.email.lower()
        super().save(*args, **kwargs)

    def get_full_name(self):
        return f"{self.first_name} {self.last_name}".strip() or self.email

    def get_short_name(self):
        return self.first_name or self.email

    def __str__(self):
        return self.email


# ============================================================
# 3) Profile: Extra user information (kept separate from authentication data)
# ============================================================
class Profile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    phone = models.CharField(max_length=20, blank=True)
    bio = models.TextField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Profile of {self.user.email}"