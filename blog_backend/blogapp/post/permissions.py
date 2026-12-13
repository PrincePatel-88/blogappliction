
from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsAuthorOrStaffOrReadOnly(BasePermission):
    """
    Anyone can read accessible posts.
    Only the author or staff can update or delete a post.
    """

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True

        return (
            request.user.is_authenticated
            and (
                obj.author_id == request.user.id
                or request.user.is_staff
            )
        )


class IsAdminOrReadOnly(BasePermission):
    """
    Anyone can read categories and tags.
    Only staff users can create, update, or delete them.
    """

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True

        return (
            request.user.is_authenticated
            and request.user.is_staff
        )
