import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import AskAI from "../components/AskAi";
import Comments from "../components/Comments";
import LikeButton from "../components/LikeButton";
import SaveButton from "../components/SaveButton"; // NEW
import {
  clearCurrentPost,
  clearSaveError,
  deletePost,
  fetchPost,
  selectCurrent,
  selectIsSaving,
  selectSaveError,
} from "../features/posts/postsSlice";

const COLORS = ["bg-indigo-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-sky-600", "bg-violet-600"];

// NEW (Read more): itne characters se bada content ho to hi "Read more" dikhega
const READ_MORE_THRESHOLD = 600;

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

function imageUrl(path) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/api\/?$/, "");
  return `${base}${path}`;
}

export default function PostDetail() {
  const { slug } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { post, isLoading, error, status } = useSelector(selectCurrent);
  const isSaving = useSelector(selectIsSaving);
  const saveError = useSelector(selectSaveError);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [expanded, setExpanded] = useState(false); // NEW (Read more)

  useEffect(() => {
    dispatch(clearSaveError());
    dispatch(fetchPost(slug));
    return () => {
      dispatch(clearCurrentPost());
    };
  }, [dispatch, slug]);

  // NEW (Read more): dusri post khulne par content wapas collapsed ho jaye
  useEffect(() => {
    setExpanded(false);
  }, [slug]);

  const handleDelete = async () => {
    const result = await dispatch(deletePost(slug));
    if (deletePost.fulfilled.match(result)) {
      navigate("/my-posts", { replace: true });
    } else {
      setConfirmOpen(false);
    }
  };

  // ---------- Loading ----------
  if (isLoading && !post) {
    return (
      <div className="mx-auto max-w-2xl animate-pulse px-4 py-8">
        <div className="h-4 w-20 rounded-full bg-slate-200" />
        <div className="mt-5 h-8 w-4/5 rounded-lg bg-slate-200" />
        <div className="mt-5 flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-slate-200" />
          <div className="space-y-2">
            <div className="h-3.5 w-28 rounded-full bg-slate-200" />
            <div className="h-3 w-44 rounded-full bg-slate-200" />
          </div>
        </div>
        <div className="mt-6 aspect-video rounded-xl bg-slate-200" />
        <div className="mt-6 space-y-3">
          <div className="h-3.5 rounded-full bg-slate-200" />
          <div className="h-3.5 rounded-full bg-slate-200" />
          <div className="h-3.5 w-2/3 rounded-full bg-slate-200" />
        </div>
      </div>
    );
  }

  // ---------- Error / 404 ----------
  if (error || !post) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-5xl">{status === 404 ? "🔍" : "⚠️"}</p>
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">
          {status === 404 ? "Post not found" : "Could not load post"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
        <div className="mt-6 flex justify-center gap-3">
          {status !== 404 && (
            <button
              onClick={() => dispatch(fetchPost(slug))}
              className="rounded-lg bg-[#9a6672] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
            >
              Try again
            </button>
          )}
          <Link
            to="/"
            className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20"
          >
            ← Home
          </Link>
        </div>
      </div>
    );
  }

  const cover = imageUrl(post.cover_image);
  const authorName = post.author?.name || "";
  const avatarColor = COLORS[(post.author?.id || 0) % COLORS.length];
  const isLong = (post.content?.length || 0) > READ_MORE_THRESHOLD; // NEW (Read more)

  return (
    <article className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1 rounded text-[13px] font-medium text-slate-500 transition hover:text-[#9a6672] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
      >
        ← All posts
      </Link>

      {/* Badges */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {post.category && (
          <Link
            to={`/?category=${post.category.slug}`}
            className="rounded-full bg-[#9a6672]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#8a5466] transition hover:bg-[#9a6672]/20"
          >
            {post.category.name}
          </Link>
        )}
        {post.status === "draft" && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-800">
            Draft (visible only to you)
          </span>
        )}
      </div>

      {/* Title */}
      <h1 className="mt-3 break-words text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
        {post.title}
      </h1>

      {/* Author row (click opens the public profile) */}
      <Link to={`/users/${post.author?.id}`} className="group/author mt-5 flex w-fit items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${avatarColor}`}
        >
          {authorName[0]?.toUpperCase()}
        </span>
        <span>
          <span className="block text-[13px] font-semibold text-slate-900 transition-colors group-hover/author:text-[#9a6672]">
            {authorName}
          </span>
          <span className="block text-xs text-slate-500">
            {formatDate(post.published_at || post.created_at)} · {post.reading_time} min read ·{" "}
            {post.views_count} views
          </span>
        </span>
      </Link>

      {/* Cover */}
      {cover && (
        <div className="mt-6 overflow-hidden rounded-xl bg-slate-100 shadow-sm ring-1 ring-slate-200">
          <img src={cover} alt={post.title} className="aspect-video w-full object-contain" />
        </div>
      )}

      {/* Action bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-2.5">
        <div className="flex items-center gap-3.5">
          <LikeButton post={post} />
          <span className="flex items-center gap-1.5 text-[13px] text-slate-500">
            <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8M8 14h5m-9 6l3-3h10a3 3 0 003-3V7a3 3 0 00-3-3H7a3 3 0 00-3 3v13z" />
            </svg>
            {post.comments_count ?? 0}
          </span>
          {/* NEW: only published posts can be saved */}
          {post.status === "published" && <SaveButton post={post} />}
        </div>

        {post.is_owner && (
          <div className="flex gap-2">
            <Link
              to={`/posts/${post.slug}/edit`}
              className="rounded-lg bg-white px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
            >
              Edit
            </Link>
            <button
              onClick={() => setConfirmOpen(true)}
              className="rounded-lg bg-white px-3.5 py-1.5 text-[13px] font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {saveError && (
        <div role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-2.5 text-[13px] text-red-700 ring-1 ring-red-200">
          {saveError}
        </div>
      )}

      {/* Content (NEW: Read more / Show less) */}
      <div className="relative mt-6">
        <div
          className={`whitespace-pre-wrap break-words font-serif text-base leading-7 text-slate-700 ${isLong && !expanded ? "max-h-48 overflow-hidden" : ""
            }`}
        >
          {post.content}
        </div>

        {/* Fade effect at the bottom when collapsed */}
        {isLong && !expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent" />
        )}
      </div>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#9a6672]/10 px-4 py-1.5 text-[13px] font-semibold text-[#8a5466] transition hover:bg-[#9a6672]/20 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/25"
        >
          {expanded ? "Show less" : "Read more"}
          <svg
            className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      )}

      {/* Tags */}
      {post.tags?.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-1.5">
          {post.tags.map((tag) => (
            <Link
              key={tag.id}
              to={`/?search=${encodeURIComponent(tag.name)}`}
              className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-100 hover:text-slate-900"
            >
              #{tag.name}
            </Link>
          ))}
        </div>
      )}

      {/* Ask AI: only for published posts (drafts are never indexed) */}
      {post.status === "published" && <AskAI postSlug={post.slug} />}

      {/* Comments (collapsed by default) */}
      {post.status === "published" && <Comments slug={post.slug} initialCount={post.comments_count} />}

      {/* ================= DELETE CONFIRM DIALOG ================= */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-lg">🗑️</div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">Delete post?</h2>
            <p className="mt-1.5 text-[13px] leading-5 text-slate-600">
              "{post.title}" will be permanently removed. It cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                onClick={() => setConfirmOpen(false)}
                disabled={isSaving}
                className="rounded-lg bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={isSaving}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {isSaving ? "Deleting..." : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}