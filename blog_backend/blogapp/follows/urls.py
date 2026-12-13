from django.urls import path

from .views import (
    FollowListView,
    FollowToggleView,
    UserPostsView,
    UserProfileView,
    UserSearchView,
)

app_name = "follows"

urlpatterns = [
    # "search/" must come BEFORE "<int:pk>/" so it is never treated as an id
    path("users/search/", UserSearchView.as_view(), name="search"),
    path("users/<int:pk>/", UserProfileView.as_view(), name="profile"),
    path("users/<int:pk>/posts/", UserPostsView.as_view(), name="posts"),
    path("users/<int:pk>/followers/", FollowListView.as_view(direction="followers"), name="followers"),
    path("users/<int:pk>/following/", FollowListView.as_view(direction="following"), name="following"),
    # POST: follow, DELETE: unfollow
    path("users/<int:pk>/follow/", FollowToggleView.as_view(), name="follow"),
]