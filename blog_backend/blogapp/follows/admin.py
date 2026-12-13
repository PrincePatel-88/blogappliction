from django.contrib import admin

from .models import Follow


@admin.register(Follow)
class FollowAdmin(admin.ModelAdmin):
    list_display = ("follower", "following", "created_at")
    list_filter = ("created_at",)
    search_fields = ("follower__email", "following__email")
    readonly_fields = ("created_at",)
    list_select_related = ("follower", "following")  # avoids extra queries per row
    raw_id_fields = ("follower", "following")        # id box instead of a huge dropdown
    date_hierarchy = "created_at"