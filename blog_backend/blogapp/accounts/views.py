from django.conf import settings
from django.middleware.csrf import get_token
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .authentication import enforce_csrf
from .models import Profile
from .serializers import (
    LoginSerializer,
    RegisterSerializer,
    UpdateProfileSerializer,
    UserSerializer,
)


# ============================================================
# HELPERS: cookies set / delete
# ============================================================
def set_auth_cookies(response, access_token=None, refresh_token=None):
    """Puts tokens into HttpOnly cookies. Tokens are never sent in the response body."""
    common = {
        "httponly": settings.AUTH_COOKIE_HTTPONLY,
        "secure": settings.AUTH_COOKIE_SECURE,
        "samesite": settings.AUTH_COOKIE_SAMESITE,
        "domain": settings.AUTH_COOKIE_DOMAIN,
    }
    if access_token:
        response.set_cookie(
            settings.AUTH_COOKIE_ACCESS,
            str(access_token),
            max_age=settings.AUTH_COOKIE_ACCESS_MAX_AGE,
            path=settings.AUTH_COOKIE_ACCESS_PATH,
            **common,
        )
    if refresh_token:
        response.set_cookie(
            settings.AUTH_COOKIE_REFRESH,
            str(refresh_token),
            max_age=settings.AUTH_COOKIE_REFRESH_MAX_AGE,
            path=settings.AUTH_COOKIE_REFRESH_PATH,
            **common,
        )


def delete_auth_cookies(response):
    """Deletes both token cookies. path/domain/samesite must match the ones used when setting them."""
    response.delete_cookie(
        settings.AUTH_COOKIE_ACCESS,
        path=settings.AUTH_COOKIE_ACCESS_PATH,
        domain=settings.AUTH_COOKIE_DOMAIN,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )
    response.delete_cookie(
        settings.AUTH_COOKIE_REFRESH,
        path=settings.AUTH_COOKIE_REFRESH_PATH,
        domain=settings.AUTH_COOKIE_DOMAIN,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def issue_csrf_cookie(request):
    """
    get_token() tells Django that a csrftoken cookie needs to be set on the response.
    The actual cookie is set by CsrfViewMiddleware during the response phase.
    """
    get_token(request)


# ============================================================
# 1) REGISTER: new account + auto login
# ============================================================
class RegisterView(APIView):
    permission_classes = [AllowAny]       # public endpoint, intentionally
    authentication_classes = []           # prevent an old/expired cookie from blocking this
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"           # 5/min in settings

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)  # 400 + field-wise errors on invalid data
        user = serializer.save()

        # Log in right after registration: generate tokens
        refresh = RefreshToken.for_user(user)

        response = Response(
            {"user": UserSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )
        set_auth_cookies(response, refresh.access_token, refresh)
        issue_csrf_cookie(request)
        return response


# ============================================================
# 2) LOGIN
# ============================================================
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"              # 5/min in settings

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        refresh = RefreshToken.for_user(user)

        response = Response({"user": UserSerializer(user).data}, status=status.HTTP_200_OK)
        set_auth_cookies(response, refresh.access_token, refresh)
        issue_csrf_cookie(request)
        return response


# ============================================================
# 3) REFRESH: new access + NEW refresh (rotation)
# ============================================================
class RefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []           # access token is usually expired when this runs
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "refresh"            # 30/min in settings

    def post(self, request):
        # Relying on cookie, so manually check CSRF here (403 if it fails)
        enforce_csrf(request)

        raw_refresh = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if not raw_refresh:
            return self._fail("Refresh token nahi mila. Dobara login karein.")

        # SimpleJWT serializer: verify + blacklist old token + issue new token
        serializer = TokenRefreshSerializer(data={"refresh": raw_refresh})
        try:
            serializer.is_valid(raise_exception=True)
        except Exception:
            # expired / blacklisted / invalid / inactive user: treat all the same
            return self._fail("Session expire ho gaya. Dobara login karein.")

        data = serializer.validated_data  # {"access": "...", "refresh": "..."} (rotation is enabled)

        response = Response({"detail": "Token refresh ho gaya."}, status=status.HTTP_200_OK)
        set_auth_cookies(response, data["access"], data.get("refresh"))
        return response

    def _fail(self, message):
        """Return 401 and delete stale cookies so the frontend gets a clean state."""
        response = Response({"detail": message}, status=status.HTTP_401_UNAUTHORIZED)
        delete_auth_cookies(response)
        return response


# ============================================================
# 4) LOGOUT
# ============================================================
class LogoutView(APIView):
    permission_classes = [AllowAny]       # logout should work even if access token is expired
    authentication_classes = []

    def post(self, request):
        enforce_csrf(request)

        raw_refresh = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()  # token is invalidated on the server too
            except TokenError:
                pass  # already expired/blacklisted, no issue

        response = Response({"detail": "Logout ho gaye."}, status=status.HTTP_200_OK)
        delete_auth_cookies(response)
        return response


# ============================================================
# 5) ME: current user (login check on page refresh)
# ============================================================
class MeView(APIView):
    permission_classes = [IsAuthenticated]  # CookieJWTAuthentication is applied by default

    def get(self, request):
        # Safety: create profile if missing (for users created before signals were added)
        Profile.objects.get_or_create(user=request.user)

        issue_csrf_cookie(request)  # ensure csrftoken cookie is fresh on page refresh
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)



# ============================================================
# 6) PROFILE: view (GET) and update (PATCH)  (NEW)
# ============================================================
class ProfileView(APIView):
    permission_classes = [IsAuthenticated]  # login required, and user only views/updates their OWN profile

    def get(self, request):
        Profile.objects.get_or_create(user=request.user)  # create profile if missing for older users
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)

    def patch(self, request):
        # instance=request.user: always updates the LOGGED-IN user, id is not taken from URL
        serializer = UpdateProfileSerializer(
            request.user, data=request.data, partial=True  # partial=True: enough to send only changed fields
        )
        serializer.is_valid(raise_exception=True)  # 400 + field-wise errors on invalid data
        serializer.save()

        # Fetch fresh user from DB so updated profile data is returned in the response
        user = type(request.user).objects.select_related("profile").get(pk=request.user.pk)
        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)