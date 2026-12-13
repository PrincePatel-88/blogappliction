from django.urls import path

from .recommend_views import ForYouView, RecommendView
from .views import AskView
from .writer_views import WriterDecisionView, WriterStartView

app_name = "ai_assistant"

urlpatterns = [
    path("ask/", AskView.as_view(), name="ask"),
    path("writer/start/", WriterStartView.as_view(), name="writer-start"),
    path("writer/decision/", WriterDecisionView.as_view(), name="writer-decision"),
    path("recommend/", RecommendView.as_view(), name="recommend"),  
    path("for-you/", ForYouView.as_view(), name="for-you"),         
]