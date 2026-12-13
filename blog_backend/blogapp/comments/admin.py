from django.contrib import admin

from .models import Comment


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("short_body", "user", "post", "is_reply", "is_active", "created_at")
    list_filter = ("is_active", "created_at")
    search_fields = ("body", "user__email", "post__title")
    readonly_fields = ("created_at", "updated_at")
    list_select_related = ("user", "post", "parent")  # avoids N+1 queries
    raw_id_fields = ("user", "post", "parent")        # ID input box instead of a large dropdown
    date_hierarchy = "created_at"
    actions = ["hide_comments", "unhide_comments"]

    @admin.display(description="Comment")
    def short_body(self, obj):
        # Long comments are truncated at 50 characters in the list
        return obj.body[:50] + ("..." if len(obj.body) > 50 else "")

    @admin.display(boolean=True, description="Reply?")
    def is_reply(self, obj):
        return obj.parent_id is not None

    @admin.action(description="Hide selected comments")
    def hide_comments(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f"{updated} comment(s) hidden.")

    @admin.action(description="Unhide selected comments")
    def unhide_comments(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f"{updated} comment(s) are visible again.")