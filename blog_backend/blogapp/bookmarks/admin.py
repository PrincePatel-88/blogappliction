from django.contrib import admin

from .models import Bookmark


@admin.register(Bookmark)
class BookmarkAdmin(admin.ModelAdmin):
    list_display = ("user", "post", "created_at")
    list_filter = ("created_at",)
    search_fields = ("user__email", "post__title")
    readonly_fields = ("created_at",)
    list_select_related = ("user", "post")  # avoids extra queries per row
    raw_id_fields = ("user", "post")        # id box instead of a huge dropdown
    date_hierarchy = "created_at"