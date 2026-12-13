import logging

from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.serializers import PostListSerializer

from .recommend_graph import get_recommend_graph
from .recommender import for_you
from ai_assistant.views import sse

logger = logging.getLogger(__name__)


class RecommendSerializer(serializers.Serializer):
    query = serializers.CharField(min_length=2, max_length=200, trim_whitespace=True)


def serialize_results(items, request):
    """Turn [{post, reason, match}] into JSON. Cards use PostListSerializer (no email, no drafts)."""
    return [
        {
            "post": PostListSerializer(item["post"], context={"request": request}).data,
            "reason": item["reason"],
            "match": item["match"],
        }
        for item in items
    ]


# ============================================================
# 1) RECOMMEND (query mode, streaming)
# ============================================================
class RecommendView(APIView):
    permission_classes = [IsAuthenticated]  # login + CSRF
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "recommend"

    def post(self, request):
        serializer = RecommendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        query = serializer.validated_data["query"]

        from django.http import StreamingHttpResponse

        response = StreamingHttpResponse(
            self._stream(request, query),
            content_type="text/event-stream",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response

    

    def _stream(self, request, query):
        graph = get_recommend_graph()
        # user comes from the auth cookie, never from the client
        graph_input = {"user": request.user, "query": query}
        final = {}

        try:
            for mode, chunk in graph.stream(graph_input, stream_mode=["custom", "updates"]):
                if mode == "custom" and isinstance(chunk, dict):
                    yield sse(chunk)  # progress events
                elif mode == "updates" and isinstance(chunk, dict):
                    for update in chunk.values():
                        if isinstance(update, dict) and ("results" in update):
                            final = update  # explain / no_match output

            yield sse(
                {
                    "type": "result",
                    "results": serialize_results(final.get("results", []), request),
                    "message": final.get("message", ""),
                }
            )
        except Exception:
            logger.exception("Recommender failed")
            yield sse({"type": "error", "message": "Recommendations are not available right now."})


# ============================================================
# 2) FOR YOU (no query, no LLM)
# ============================================================
class ForYouView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "recommend"

    def get(self, request):
        items = for_you(request.user, limit=6)
        data = [
            {
                "post": PostListSerializer(item["post"], context={"request": request}).data,
                "reason": "Based on your likes, saves and follows" if item["personal"] > 0 else "Popular and recent",
                "match": None,
            }
            for item in items
        ]
        return Response({"results": data})