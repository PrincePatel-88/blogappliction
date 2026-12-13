from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


# ============================================================
# HELPER: function that creates a unique slug
# ============================================================
def unique_slugify(instance, value, max_length):
    """
    "My First Post" -> "my-first-post"
    If someone else already has this slug, it appends "my-first-post-2", "-3"...
    """
    model = instance.__class__
    base = slugify(value, allow_unicode=True)[: max_length - 10] or "item"  # Hindi titles will also work
    slug = base
    counter = 2

    # exclude(pk=instance.pk): avoid colliding with itself (when editing)
    while model.objects.filter(slug=slug).exclude(pk=instance.pk).exists():
        slug = f"{base}-{counter}"
        counter += 1
    return slug


# ============================================================
# 1) CATEGORY
# ============================================================
class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True, allow_unicode=True)
    description = models.CharField(max_length=255, blank=True)

    class Meta:
        verbose_name_plural = "categories"  # "Categories" instead of "Categorys" in admin
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slugify(self, self.name, 100)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


# ============================================================
# 2) TAG
# ============================================================
class Tag(models.Model):
    name = models.CharField(max_length=50, unique=True)
    slug = models.SlugField(max_length=70, unique=True, blank=True, allow_unicode=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slugify(self, self.name, 70)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


# ============================================================
# 3) POST
# ============================================================
class Post(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"              # visible only to the author
        PUBLISHED = "published", "Published"  # visible to everyone

    # ---- Whose post is this ----
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,   # if user is deleted, their posts are also deleted
        related_name="posts",       # all their posts via user.posts.all()
    )

    # ---- Content ----
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True, allow_unicode=True)
    excerpt = models.CharField(max_length=300, blank=True)  # short summary on the card
    content = models.TextField()
    cover_image = models.ImageField(upload_to="posts/covers/%Y/%m/", blank=True, null=True)

    # ---- Organization ----
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,  # if category is deleted, keep the post and leave category empty
        null=True,
        blank=True,
        related_name="posts",
    )
    tags = models.ManyToManyField(Tag, blank=True, related_name="posts")

    # ---- Status and counters ----
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    views_count = models.PositiveIntegerField(default=0)

    # ---- Time ----
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(null=True, blank=True)  # time when published for the first time

    class Meta:
        ordering = ["-published_at", "-created_at"]  # newest posts first
        indexes = [
            models.Index(fields=["status", "-published_at"]),  # speeds up home page query
            models.Index(fields=["author", "-created_at"]),    # speeds up my posts query
        ]

    def save(self, *args, **kwargs):
        # 1) Slug is created only the first time. It does not change when the title changes,
        #    so old links (SEO / shared links) don't break.
        if not self.slug:
            self.slug = unique_slugify(self, self.title, 220)

        # 2) If excerpt is empty, generate it from the start of content
        if not self.excerpt:
            plain = " ".join(self.content.split())  # remove extra spaces/newlines
            self.excerpt = plain[:200] + ("..." if len(plain) > 200 else "")

        # 3) Set timestamp as soon as it is published for the first time. Moving back to draft keeps the old time
        if self.status == self.Status.PUBLISHED and self.published_at is None:
            self.published_at = timezone.now()

        super().save(*args, **kwargs)

    @property
    def reading_time(self):
        """Estimated reading time (in minutes): ~200 words per minute, at least 1."""
        words = len(self.content.split())
        return max(1, round(words / 200))

    def __str__(self):
        return self.title