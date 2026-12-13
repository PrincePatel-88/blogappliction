from django.conf import settings
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication


def enforce_csrf(request):
    """
    Manually runs Django's CSRF check.
    Since DRF views are csrf_exempt, we have to apply this check ourselves.
    """
    def dummy_get_response(request):  # CSRFCheck needs a callable, this does nothing
        return None

    check = CSRFCheck(dummy_get_response)
    check.process_request(request)                       # Reads the csrftoken cookie
    reason = check.process_view(request, None, (), {})   # Matches it with the X-CSRFToken header
    if reason:
        # If it doesn't match, raise 403 Forbidden
        raise exceptions.PermissionDenied(f"CSRF check failed: {reason}")


class CookieJWTAuthentication(JWTAuthentication):
    """
    Read the access token from an HttpOnly cookie, verify it, and enforce CSRF.
    """

    def authenticate(self, request):
        # 1) Get the cookie name from settings (we will define it in settings.py)
        cookie_name = getattr(settings, "AUTH_COOKIE_ACCESS", "access_token")
        raw_token = request.COOKIES.get(cookie_name)

        # 2) If there is no cookie -> return None (meaning "this class does not recognize this request")
        #    DRF then treats it as anonymous, and a view with IsAuthenticated will return 401
        if raw_token is None:
            return None

        # 3) Verify the token: signature, expiry, token type. If invalid, raise InvalidToken (401)
        validated_token = self.get_validated_token(raw_token)

        # 4) Fetch the user from the DB using the user id inside the token (inactive users are rejected here)
        user = self.get_user(validated_token)

        # 5) CSRF check only on unsafe methods (not on GET/HEAD/OPTIONS)
        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            enforce_csrf(request)

        # 6) (user, token) tuple: DRF uses this to set request.user and request.auth
        return (user, validated_token)