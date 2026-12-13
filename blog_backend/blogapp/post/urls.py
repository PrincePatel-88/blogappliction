from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CategoryListView, PostViewSet, TagListView

app_name = "post"

router = DefaultRouter()
router.register("posts", PostViewSet, basename="post")  # /posts/, /posts/<slug>/, /posts/my-posts/

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="categories"),
    path("tags/", TagListView.as_view(), name="tags"),
    path("", include(router.urls)),
]