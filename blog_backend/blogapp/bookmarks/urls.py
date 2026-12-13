from django.urls import path

from .views import SavedListView, SaveToggleView

app_name = "bookmarks"

urlpatterns = [
    path("saved/", SavedListView.as_view(), name="saved"),
    # POST: save, DELETE: unsave (<str:slug> also works for unicode slugs)
    path("posts/<str:slug>/save/", SaveToggleView.as_view(), name="save"),
]