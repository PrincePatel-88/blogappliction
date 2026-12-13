import math
from collections import Counter
from datetime import timedelta

from django.utils import timezone

from bookmarks.models import Bookmark
from follows.models import Follow
from likes.models import Like
from post.models import Post
from post.views import annotate_counts

from .vectorstore import get_store

# Posts below this similarity are not considered a match (tune after testing with your data)
MIN_RELEVANCE = 0.51
CHUNKS_TO_FETCH = 24   # chunks pulled from Chroma before grouping by post
HALF_LIFE_DAYS = 60    # a post loses half of its freshness score every 60 days

# Query mode result limits
QUERY_RESULT_LIMIT = 1   # strict top 1. Set 3 to allow a few close matches
CLOSE_MATCH_GAP = 0.10   # an extra result is kept only if within 10 points of the best one

WEIGHTS = {
    # Relevance dominates, so a popular but weaker match cannot beat the right blog
    "query": {"relevance": 0.80, "popularity": 0.08, "freshness": 0.05, "personal": 0.07},
    "for_you": {"relevance": 0.00, "popularity": 0.30, "freshness": 0.20, "personal": 0.50},
}


# ============================================================
# 1) CANDIDATES: semantic search, grouped by post
# ============================================================
def find_candidates(query: str, user) -> list[dict]:
    """
    Search Chroma, keep the best chunk of every post, then load posts from the database.
    Drafts are never indexed, and the user's own posts are removed here.
    """
    where = {"status": "published"}  # filter is applied by code, never by the LLM
    results = get_store().similarity_search_with_score(query, k=CHUNKS_TO_FETCH, filter=where)

    best = {}  # post_id -> {"similarity": float, "snippet": str}
    for doc, distance in results:
        post_id = doc.metadata.get("post_id")
        similarity = max(0.0, 1.0 - float(distance))  # the collection uses cosine distance
        if post_id not in best or similarity > best[post_id]["similarity"]:
            best[post_id] = {"similarity": similarity, "snippet": doc.page_content}

    if not best:
        return []

    posts = annotate_counts(
        Post.objects.select_related("author", "category").prefetch_related("tags"),
        user,
    ).filter(pk__in=best.keys(), status=Post.Status.PUBLISHED).exclude(author=user)

    return [
        {
            "post": post,
            "relevance": best[post.id]["similarity"],
            "snippet": best[post.id]["snippet"],
        }
        for post in posts
    ]


# ============================================================
# 2) PROFILE: what does this user like?
# ============================================================
def build_profile(user) -> dict:
    """Category preferences, followed authors and posts the user has already seen."""
    liked = list(Like.objects.filter(user=user).values_list("post_id", "post__category_id"))
    saved = list(Bookmark.objects.filter(user=user).values_list("post_id", "post__category_id"))

    categories = Counter()
    for _, category_id in liked:
        if category_id:
            categories[category_id] += 1
    for _, category_id in saved:
        if category_id:
            categories[category_id] += 2  # saving shows stronger interest than liking

    top = max(categories.values()) if categories else 0
    affinity = {cid: count / top for cid, count in categories.items()}  # 0..1

    followed = set(Follow.objects.filter(follower=user).values_list("following_id", flat=True))
    seen = {post_id for post_id, _ in liked} | {post_id for post_id, _ in saved}

    return {
        "affinity": affinity,
        "followed": followed,
        "seen": seen,
        "is_cold_start": not affinity and not followed,  # new user: no signals yet
    }


# ============================================================
# 3) SIGNALS (each one is 0..1)
# ============================================================
def _popularity_raw(post) -> float:
    return post.likes_count * 3 + post.comments_count * 2 + post.views_count * 0.5


def _freshness(post) -> float:
    published = post.published_at or post.created_at
    age_days = max(0.0, (timezone.now() - published) / timedelta(days=1))
    return 0.5 ** (age_days / HALF_LIFE_DAYS)


def _personal(post, profile) -> float:
    if profile["is_cold_start"]:
        return 0.0
    category_score = profile["affinity"].get(post.category_id, 0.0)
    author_score = 1.0 if post.author_id in profile["followed"] else 0.0
    return 0.6 * category_score + 0.4 * author_score


# ============================================================
# 4) RANK
# ============================================================
def rank(candidates: list[dict], user, mode: str = "query", limit: int = 5) -> list[dict]:
    """Add the 4 signals and the final score to every candidate, best first."""
    if not candidates:
        return []

    weights = WEIGHTS[mode]
    profile = build_profile(user)

    # Log scale: one viral post must not flatten everything else
    max_raw = max(_popularity_raw(c["post"]) for c in candidates)
    max_log = math.log1p(max_raw)

    for c in candidates:
        post = c["post"]
        c["popularity"] = math.log1p(_popularity_raw(post)) / max_log if max_log > 0 else 0.0
        c["freshness"] = _freshness(post)
        c["personal"] = _personal(post, profile)
        c.setdefault("relevance", 0.0)
        c["score"] = (
            weights["relevance"] * c["relevance"]
            + weights["popularity"] * c["popularity"]
            + weights["freshness"] * c["freshness"]
            + weights["personal"] * c["personal"]
        )

    candidates.sort(key=lambda c: c["score"], reverse=True)
    return candidates[:limit]


def keep_best(ranked: list[dict], limit: int = QUERY_RESULT_LIMIT) -> list[dict]:
    """Keep only results close to the best relevance, so weak extras are dropped."""
    if not ranked:
        return []
    best = ranked[0]["relevance"]
    close = [r for r in ranked if best - r["relevance"] <= CLOSE_MATCH_GAP]
    return close[:limit]


# ============================================================
# 5) FOR YOU: recommendations without a query
# ============================================================
def for_you(user, limit: int = 6) -> list[dict]:
    profile = build_profile(user)

    posts = (
        annotate_counts(
            Post.objects.select_related("author", "category").prefetch_related("tags"),
            user,
        )
        .filter(status=Post.Status.PUBLISHED)
        .exclude(author=user)
        .exclude(pk__in=profile["seen"])  # do not recommend what the user already liked or saved
        .order_by("-published_at")[:100]  # recent pool, then ranked by score
    )

    candidates = [{"post": p, "relevance": 0.0, "snippet": p.excerpt} for p in posts]
    return rank(candidates, user, mode="for_you", limit=limit)