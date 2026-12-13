from django.contrib import admin

from .models import Like


@admin.register(Like)
class LikeAdmin(admin.ModelAdmin):
    list_display = ("user", "post", "created_at")
    list_filter = ("created_at",)
    search_fields = ("user__email", "post__title")
    readonly_fields = ("created_at",)
    list_select_related = ("user", "post")  # no extra queries will run when opening the list
    raw_id_fields = ("user", "post")        # small ID box instead of a dropdown of thousands of users/posts
    date_hierarchy = "created_at"           # drill down by date at the top (year > month > day)