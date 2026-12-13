import json
import logging

from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from langchain_core.messages import HumanMessage
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.models import Post

from .graph import get_graph

logger = logging.getLogger(__name__)

MAX_QUESTION_LENGTH = 500


# ============================================================
# 1) INPUT VALIDATION
# ============================================================
class AskSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=MAX_QUESTION_LENGTH, trim_whitespace=True)
    # Optional: limit the question to one post
    post_slug = serializers.CharField(max_length=220, required=False, allow_blank=True)
    # Chosen by the frontend, only letters/digits/-/_ so it cannot break the thread_id format
    conversation_id = serializers.RegexField(r"^[A-Za-z0-9_-]{8,64}$")


# ============================================================
# 2) SSE HELPER
# ============================================================
def sse(payload: dict) -> str:
    # One SSE message: "data: <json>" followed by a blank line
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


# ============================================================
# 3) ASK VIEW
# ============================================================
class AskView(APIView):
    permission_classes = [IsAuthenticated]  # login required (CSRF is checked by the default auth class)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"                   # 10/min from settings

    def post(self, request):
        serializer = AskSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # The post filter is decided here on the server, never by the LLM or the client.
        # Only published posts can be asked about; drafts and unknown slugs give 404.
        post_id = None
        scope = "all"
        slug = data.get("post_slug")
        if slug:
            post = get_object_or_404(Post, slug=slug, status=Post.Status.PUBLISHED)
            post_id = post.id
            scope = f"post-{post.id}"

        # The user id comes from the auth cookie, so users cannot read each other's chats
        thread_id = f"{request.user.id}:{scope}:{data['conversation_id']}"
        question = data["question"]

        response = StreamingHttpResponse(
            self._stream(question, post_id, thread_id),
            content_type="text/event-stream",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"  # stops nginx from buffering the stream
        return response

    def _stream(self, question, post_id, thread_id):
        graph = get_graph()
        config = {"configurable": {"thread_id": thread_id}}
        inputs = {"messages": [HumanMessage(question)], "post_id": post_id}

        final_answer = None
        final_sources = []

        try:
            # "messages" gives LLM tokens, "updates" gives each node's output
            for mode, chunk in graph.stream(inputs, config, stream_mode=["messages", "updates"]):
                if mode == "messages":
                    message_chunk, metadata = chunk
                    # Only the answer node streams to the user. Router/grader/rewrite stay hidden.
                    if metadata.get("langgraph_node") == "generate" and message_chunk.content:
                        yield sse({"type": "token", "text": message_chunk.content})

                elif mode == "updates" and isinstance(chunk, dict):
                    # The last node to finish (generate / not_found / chitchat) holds the final answer
                    for update in chunk.values():
                        if isinstance(update, dict) and update.get("messages"):
                            final_answer = update["messages"][-1].content
                            final_sources = update.get("sources", [])

            yield sse(
                {
                    "type": "final",
                    "answer": final_answer or "",
                    "sources": final_sources,
                }
            )
        except Exception:
            # Log the real error for us, show a safe message to the user
            logger.exception("AI request failed")
            yield sse(
                {
                    "type": "error",
                    "message": "The AI service is not available right now. Please try again later.",
                }
            )