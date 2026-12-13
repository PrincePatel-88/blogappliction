from functools import lru_cache

from django.conf import settings
from langchain_chroma import Chroma
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from .llm import get_embeddings

COLLECTION_NAME = "blog_posts"

# Smaller chunks = better search accuracy, less context. 800 chars is a good balance for blog posts
splitter = RecursiveCharacterTextSplitter(
    chunk_size=800,
    chunk_overlap=120,  # slight overlap between chunks so sentences are not cut mid-thought
    separators=["\n\n", "\n", ". ", " ", ""],
)


# ============================================================
# 1) STORE: created once, then reused
# ============================================================
@lru_cache(maxsize=1)
def get_store():
    return Chroma(
        collection_name=COLLECTION_NAME,
        embedding_function=get_embeddings(),
        persist_directory=str(settings.CHROMA_DIR),       # saved on disk so data persists across restarts
        collection_metadata={"hnsw:space": "cosine"},     # cosine similarity for text matching
    )


# ============================================================
# 2) DELETE: remove all chunks for a post
# ============================================================
def delete_post(post_id: int) -> None:
    store = get_store()
    existing = store.get(where={"post_id": post_id})  # all chunks belonging to this post
    if existing["ids"]:
        store.delete(ids=existing["ids"])


# ============================================================
# 3) INDEX: split a post into chunks and store them
# ============================================================
def index_post(post) -> int:
    """
    Indexes a published post. If it is a draft, only removes any existing index entry.
    Returns: number of chunks created.
    """
    # Remove old chunks first so edits do not leave stale or duplicate content behind
    delete_post(post.id)

    if post.status != "published":
        return 0  # drafts are never indexed

    # Prepend the title so queries asking what a blog is about or its title still match
    category = post.category.name if post.category else ""
    full_text = f"{post.title}\n\n{post.content}"
    pieces = splitter.split_text(full_text)
    if not pieces:
        return 0

    documents = [
        Document(
            page_content=piece,
            metadata={
                "post_id": post.id,
                "slug": post.slug,
                "title": post.title,
                "category": category,
                "status": "published",
                "chunk_index": i,
            },
        )
        for i, piece in enumerate(pieces)
    ]
    ids = [f"post-{post.id}-{i}" for i in range(len(documents))]

    get_store().add_documents(documents, ids=ids)
    return len(documents)


# ============================================================
# 4) SEARCH: retrieve the most relevant chunks
# ============================================================
def search(query: str, post_id: int | None = None, k: int = 4) -> list[Document]:
    # Filter is enforced by server code, never by the LLM. Always published; scoped to post_id if given
    conditions = [{"status": "published"}]
    if post_id is not None:
        conditions.append({"post_id": post_id})
    where = conditions[0] if len(conditions) == 1 else {"$and": conditions}

    return get_store().similarity_search(query, k=k, filter=where)