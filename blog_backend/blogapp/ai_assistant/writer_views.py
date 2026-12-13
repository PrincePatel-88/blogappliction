import logging

from django.http import StreamingHttpResponse
from langgraph.types import Command
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from post.models import Post

from .views import sse  # reuse the SSE formatter from the Ask AI view
from .writer_graph import LENGTHS, MAX_REVISIONS, TONES, get_writer_graph

logger = logging.getLogger(__name__)

MAX_IMAGE_SIZE = 2 * 1024 * 1024  # 2 MB, same limit as normal posts
ALLOWED_IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp")
SESSION_REGEX = r"^[A-Za-z0-9_-]{8,64}$"


# ============================================================
# 1) INPUT VALIDATION
# ============================================================
class StartSerializer(serializers.Serializer):
    session_id = serializers.RegexField(SESSION_REGEX)
    topic = serializers.CharField(min_length=5, max_length=300, trim_whitespace=True)
    tone = serializers.ChoiceField(choices=TONES, default="professional")
    length = serializers.ChoiceField(choices=list(LENGTHS), default="medium")


class DecisionSerializer(serializers.Serializer):
    session_id = serializers.RegexField(SESSION_REGEX)
    action = serializers.ChoiceField(choices=["approve", "revise", "cancel"])
    feedback = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    status = serializers.ChoiceField(choices=["draft", "published"], default="draft")
    cover_image = serializers.ImageField(required=False, allow_null=True)  # Pillow verifies it is a real image

    def validate_cover_image(self, value):
        if value is None:
            return value
        if value.size > MAX_IMAGE_SIZE:
            raise serializers.ValidationError("Image must be smaller than 2 MB.")
        if getattr(value, "content_type", "") not in ALLOWED_IMAGE_TYPES:
            raise serializers.ValidationError("Only JPG, PNG or WEBP images are allowed.")
        return value

    def validate(self, attrs):
        # A revise request must say what to change
        if attrs["action"] == "revise" and not attrs.get("feedback", "").strip():
            raise serializers.ValidationError({"feedback": "Tell the agent what to change."})
        return attrs


# ============================================================
# 2) HELPERS
# ============================================================
def make_thread_id(user, session_id: str) -> str:
    # user.id comes from the auth cookie, so users cannot touch each other's drafts
    return f"writer:{user.id}:{session_id}"


def pending_draft(graph, config):
    """If the graph is paused at review, return the draft shown to the user, else None."""
    snapshot = graph.get_state(config)
    for task in snapshot.tasks:
        if task.interrupts:
            return task.interrupts[0].value
    return None


def run_and_stream(graph, graph_input, config):
    """
    Run the graph and yield SSE events.
    Ends with 'draft' (paused for review), 'done' (finished) or 'error'.
    """
    try:
        # "custom" carries the progress messages written by the nodes
        for mode, chunk in graph.stream(graph_input, config, stream_mode=["custom", "updates"]):
            if mode == "custom" and isinstance(chunk, dict):
                yield sse(chunk)

        draft = pending_draft(graph, config)
        if draft is not None:
            yield sse({"type": "draft", "draft": draft})
        else:
            result = graph.get_state(config).values.get("result", {})
            yield sse({"type": "done", "result": result})
    except Exception:
        logger.exception("Blog writer failed")
        yield sse({"type": "error", "message": "The writer is not available right now. Please try again."})


def sse_response(generator):
    response = StreamingHttpResponse(generator, content_type="text/event-stream")
    response["Cache-Control"] = "no-cache"
    response["X-Accel-Buffering"] = "no"  # stop nginx from buffering the stream
    return response


# ============================================================
# 3) START: run plan -> write -> assemble, then pause for review
# ============================================================
class WriterStartView(APIView):
    permission_classes = [IsAuthenticated]  # login + CSRF
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "writer"
    parser_classes = [JSONParser]

    def post(self, request):
        serializer = StartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        graph = get_writer_graph()
        config = {"configurable": {"thread_id": make_thread_id(request.user, data["session_id"])}}

        # A session id can be used only once
        if graph.get_state(config).values:
            return Response({"detail": "This session already exists."}, status=status.HTTP_409_CONFLICT)

        graph_input = {
            "user_id": request.user.id,  # from the server, never from the client or the LLM
            "topic": data["topic"],
            "tone": data["tone"],
            "length": data["length"],
        }
        return sse_response(run_and_stream(graph, graph_input, config))


# ============================================================
# 4) DECISION: approve / revise / cancel
# ============================================================
class WriterDecisionView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "writer_decision"
    parser_classes = [MultiPartParser, FormParser, JSONParser]  # multipart: cover image upload

    def post(self, request):
        serializer = DecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)  # invalid image fails here, before anything is saved
        data = serializer.validated_data

        graph = get_writer_graph()
        config = {"configurable": {"thread_id": make_thread_id(request.user, data["session_id"])}}

        # Permission can only be given for a draft that is really waiting for review
        if pending_draft(graph, config) is None:
            return Response(
                {"detail": "There is no draft waiting for review in this session."},
                status=status.HTTP_409_CONFLICT,
            )

        resume = Command(
            resume={
                "action": data["action"],
                "feedback": data.get("feedback", ""),
                "status": data["status"],
            }
        )

        # ---------- revise: stream progress again, then a new draft ----------
        if data["action"] == "revise":
            return sse_response(run_and_stream(graph, resume, config))

        # ---------- approve / cancel: finish and return JSON ----------
        try:
            graph.invoke(resume, config)
            result = graph.get_state(config).values.get("result", {})
        except Exception:
            logger.exception("Blog writer decision failed")
            return Response(
                {"detail": "Could not complete the request. Please try again."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        # Attach the cover image to the saved post (the graph cannot carry files)
        image = data.get("cover_image")
        if result.get("status") == "saved" and image:
            post = Post.objects.get(pk=result["post_id"], author=request.user)
            post.cover_image.save(image.name, image, save=True)

        return Response(result, status=status.HTTP_200_OK)