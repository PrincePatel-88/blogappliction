from rest_framework.permissions import SAFE_METHODS, BasePermission


# ============================================================
# 1) IsNotAuthenticated: only for people who are NOT logged in
# ============================================================
class IsNotAuthenticated(BasePermission):
    """
    Can be used on views like register/login, so an already
    logged-in user cannot register again.
    """
    message = "You are already logged in."

    def has_permission(self, request, view):
        # True (allow) if user is not logged in, otherwise False (403)
        return not (request.user and request.user.is_authenticated)


# ============================================================
# 2) IsOwner: only the owner of the object can view/modify it
# ============================================================
class IsOwner(BasePermission):
    """
    Object-level permission. Checked when get_object() runs in the view.
    Assumes the object has a `user` field (like Profile.user).
    """
    message = "You can only access your own data."

    def has_object_permission(self, request, view, obj):
        # If obj itself is a User, compare directly, otherwise via obj.user
        owner = getattr(obj, "user", obj)
        return owner == request.user


# ============================================================
# 3) IsOwnerOrReadOnly: everyone can view, only owner can modify
# ============================================================
class IsOwnerOrReadOnly(BasePermission):
    """
    For cases like a blog post: GET for everyone, PUT/PATCH/DELETE only for the owner.
    """
    message = "Only the owner can modify this object."

    def has_object_permission(self, request, view, obj):
        # SAFE_METHODS = GET, HEAD, OPTIONS (do not modify data)
        if request.method in SAFE_METHODS:
            return True
        owner = getattr(obj, "user", getattr(obj, "author", obj))
        return owner == request.user


# ============================================================
# 4) IsAdminUser: only staff users
# ============================================================
class IsStaffUser(BasePermission):
    """Only those who have is_staff=True (for admin-only endpoints)."""
    message = "Only an admin can perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and request.user.is_staff
        )