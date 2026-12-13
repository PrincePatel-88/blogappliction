import re
import sqlite3
from functools import lru_cache
from typing import TypedDict

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import StreamWriter, interrupt

from post.models import Category, Post, Tag

from .llm import get_llm

MAX_REVISIONS = 5  # stop endless (and expensive) revise loops

# length -> (number of sections, target words per section)
LENGTHS = {
    "short": (3, 120),
    "medium": (4, 200),
    "long": (6, 250),
}
TONES = ("professional", "casual", "educational", "storytelling")


# ============================================================
# 1) STATE
# ============================================================
class WriterState(TypedDict, total=False):
    user_id: int            # set by the view from request.user, never by the client or the LLM
    topic: str
    tone: str
    length: str
    outline: list[str]      # section headings
    sections: list[str]     # written section bodies (same order as outline)
    previous_sections: list[str]  # last draft, used when revising
    feedback: str           # latest revise instruction from the user
    revisions: int
    title: str
    excerpt: str
    category: str           # existing category name or ""
    tags: list[str]         # existing tag names
    content: str            # full article as plain text
    decision: dict          # {"action": "approve|revise|cancel", "feedback": str, "status": "draft|published"}
    result: dict            # final outcome (saved / cancelled)


# ============================================================
# 2) HELPERS
# ============================================================
def _llm(temperature=0.7):
    return get_llm(temperature=temperature, streaming=False)


def _clean(text: str) -> str:
    """The UI shows plain text, so remove markdown symbols the model may add anyway."""
    text = re.sub(r"^\s*#{1,6}\s*", "", text, flags=re.MULTILINE)  # headings
    text = text.replace("**", "").replace("__", "")                  # bold
    text = re.sub(r"^\s*[\*\-]\s+", "- ", text, flags=re.MULTILINE)  # bullets -> "- "
    text = re.sub(r"\n{3,}", "\n\n", text)                           # extra blank lines
    return text.strip()


def _parse_outline(raw: str, count: int, topic: str) -> list[str]:
    lines = []
    for line in raw.splitlines():
        line = re.sub(r"^\s*(\d+[\.\)]|[-*•])\s*", "", line).strip(" *#:\"")
        if 2 < len(line) <= 80:
            lines.append(line)
    if len(lines) < 2:
        lines = ["Introduction", f"Key Ideas About {topic}", "Practical Tips", "Conclusion"]
    return lines[:count]


def _match_name(value: str, choices: list[str]) -> str:
    """Return the existing name that equals value (case-insensitive), or ''."""
    value = value.strip().lower()
    for name in choices:
        if name.lower() == value:
            return name
    return ""


# ============================================================
# 3) NODES
# ============================================================
def plan(state: WriterState, writer: StreamWriter):
    writer({"type": "progress", "message": "Planning the outline..."})
    count, _ = LENGTHS[state["length"]]

    prompt = (
        f"Create an outline for a blog post about: {state['topic']}\n"
        f"Write exactly {count} section headings, one per line.\n"
        "The first heading should be an introduction and the last should be a conclusion.\n"
        "Output only the headings, no numbers, no extra text."
    )
    raw = _llm(0.4).invoke(prompt).content
    outline = _parse_outline(raw, count, state["topic"])
    return {"outline": outline, "sections": [], "previous_sections": [], "revisions": 0, "feedback": ""}


def write_section(state: WriterState, writer: StreamWriter):
    outline = state["outline"]
    sections = state.get("sections", [])
    index = len(sections)
    heading = outline[index]
    _, words = LENGTHS[state["length"]]

    writer({"type": "progress", "message": f"Writing section {index + 1}/{len(outline)}: {heading}"})

    previous = state.get("previous_sections", [])
    revise_part = ""
    if state.get("feedback") and index < len(previous):
        revise_part = (
            "\nThis is a revision. Here is the previous version of this section:\n"
            f"{previous[index]}\n\n"
            f"Rewrite it and apply this feedback from the author: {state['feedback']}\n"
        )

    prompt = (
        f"You are writing one section of a blog post about: {state['topic']}\n"
        f"Full outline: {', '.join(outline)}\n"
        f"Write ONLY the section titled: {heading}\n"
        f"Tone: {state['tone']}. Length: about {words} words.\n"
        "Rules: plain text only. Do not use markdown symbols such as # or *. "
        "Do not repeat the section title. Do not write other sections. "
        "Write in clear paragraphs, and use short lines starting with '- ' only if a list helps."
        f"{revise_part}"
    )
    body = _clean(_llm(0.7).invoke(prompt).content)
    return {"sections": sections + [body or "(This section could not be generated.)"]}


def assemble(state: WriterState, writer: StreamWriter):
    writer({"type": "progress", "message": "Preparing title, summary, category and tags..."})

    content = "\n\n".join(
        f"{heading}\n\n{body}" for heading, body in zip(state["outline"], state["sections"])
    )

    category_names = list(Category.objects.values_list("name", flat=True))
    tag_names = list(Tag.objects.values_list("name", flat=True))

    prompt = (
        "Read this blog draft and produce metadata for it.\n"
        f"Topic: {state['topic']}\n"
        f"Draft start: {content[:1200]}\n\n"
        f"Available categories: {', '.join(category_names) or 'none'}\n"
        f"Available tags: {', '.join(tag_names) or 'none'}\n\n"
        "Reply in exactly this format, one item per line:\n"
        "TITLE: a catchy title under 80 characters\n"
        "EXCERPT: a one or two sentence summary under 250 characters\n"
        "CATEGORY: one name from the available categories, or none\n"
        "TAGS: up to 3 names from the available tags, comma separated, or none"
    )
    raw = _llm(0.3).invoke(prompt).content

    fields = {}
    for line in raw.splitlines():
        key, _, value = line.partition(":")
        if value:
            fields[key.strip().upper()] = value.strip().strip('"')

    title = _clean(fields.get("TITLE", "")).strip()[:200] or state["topic"].strip().title()[:200]
    excerpt = _clean(fields.get("EXCERPT", ""))[:300]
    category = _match_name(fields.get("CATEGORY", ""), category_names)
    tags = []
    for raw_tag in fields.get("TAGS", "").split(","):
        matched = _match_name(raw_tag, tag_names)
        if matched and matched not in tags:
            tags.append(matched)

    return {"title": title, "excerpt": excerpt, "category": category, "tags": tags[:3], "content": content}


def review(state: WriterState):
    # IMPORTANT: no side effects before interrupt(). On resume this node runs again from the top.
    decision = interrupt(
        {
            "title": state["title"],
            "excerpt": state["excerpt"],
            "category": state["category"],
            "tags": state["tags"],
            "content": state["content"],
            "revisions": state.get("revisions", 0),
            "max_revisions": MAX_REVISIONS,
        }
    )

    action = decision.get("action") if isinstance(decision, dict) else None
    if action not in ("approve", "revise", "cancel"):
        action = "cancel"  # unknown input is never treated as permission

    if action == "revise" and state.get("revisions", 0) >= MAX_REVISIONS:
        return {
            "decision": {"action": "cancel"},
            "result": {"status": "cancelled", "reason": "Revision limit reached."},
        }

    if action == "cancel":
        return {"decision": {"action": "cancel"}, "result": {"status": "cancelled", "reason": "Cancelled by user."}}

    status = decision.get("status")
    return {
        "decision": {
            "action": action,
            "feedback": str(decision.get("feedback", ""))[:500],
            "status": status if status in ("draft", "published") else "draft",
        }
    }


def revise(state: WriterState, writer: StreamWriter):
    writer({"type": "progress", "message": "Applying your feedback..."})
    return {
        "previous_sections": state["sections"],
        "sections": [],
        "feedback": state["decision"].get("feedback", ""),
        "revisions": state.get("revisions", 0) + 1,
    }


def save(state: WriterState, writer: StreamWriter):
    """The ONLY node that writes to the database. It runs only after an explicit approve."""
    writer({"type": "progress", "message": "Saving the post..."})
    User = get_user_model()
    author = User.objects.get(pk=state["user_id"])  # from the server, not from the client

    with transaction.atomic():
        post = Post.objects.create(
            author=author,
            title=state["title"],
            excerpt=state.get("excerpt", ""),
            content=state["content"],
            category=Category.objects.filter(name=state.get("category")).first(),
            status=state["decision"]["status"],
        )
        tags = Tag.objects.filter(name__in=state.get("tags", []))
        post.tags.set(tags)

    return {"result": {"status": "saved", "post_id": post.id, "slug": post.slug, "post_status": post.status}}


# ============================================================
# 4) EDGES
# ============================================================
def after_write(state: WriterState) -> str:
    return "write_section" if len(state["sections"]) < len(state["outline"]) else "assemble"


def after_review(state: WriterState) -> str:
    return {"approve": "save", "revise": "revise"}.get(state["decision"]["action"], END)


# ============================================================
# 5) BUILD THE GRAPH
# ============================================================
@lru_cache(maxsize=1)
def get_writer_graph():
    builder = StateGraph(WriterState)

    builder.add_node("plan", plan)
    builder.add_node("write_section", write_section)
    builder.add_node("assemble", assemble)
    builder.add_node("review", review)
    builder.add_node("revise", revise)
    builder.add_node("save", save)

    builder.add_edge(START, "plan")
    builder.add_edge("plan", "write_section")
    builder.add_conditional_edges(
        "write_section", after_write, {"write_section": "write_section", "assemble": "assemble"}
    )
    builder.add_edge("assemble", "review")
    builder.add_conditional_edges(
        "review", after_review, {"save": "save", "revise": "revise", END: END}
    )
    builder.add_edge("revise", "write_section")  # loop: rewrite sections with the feedback
    builder.add_edge("save", END)

    # interrupt() needs a checkpointer: the paused draft is stored here between requests
    conn = sqlite3.connect(str(settings.BASE_DIR / "ai_writer.sqlite3"), check_same_thread=False)
    return builder.compile(checkpointer=SqliteSaver(conn))