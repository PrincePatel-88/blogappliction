from django.urls import path

from .views import LoginView, LogoutView, MeView, ProfileView, RefreshView, RegisterView

app_name = "accounts"

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),  # POST: new account
    path("login/", LoginView.as_view(), name="login"),           # POST: email + password
    path("refresh/", RefreshView.as_view(), name="refresh"),     # POST: new access + refresh
    path("logout/", LogoutView.as_view(), name="logout"),        # POST: blacklist token + delete cookies
    path("me/", MeView.as_view(), name="me"),                    # GET: current user
    path("profile/", ProfileView.as_view(), name="profile"),     # GET: view profile, PATCH: update profile 
]