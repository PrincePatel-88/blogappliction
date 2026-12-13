import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { selectIsAuthenticated, selectUser } from "../features/auth/authSlice";
import {
  addComment,
  clearCommentError,
  editComment,
  fetchComments,
  removeComment,
  resetComments,
  selectComments,
} from "../features/comments/commentsSlice";

const MAX_BODY = 1000;
const COLORS = ["bg-indigo-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-sky-600", "bg-violet-600"];

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function Chevron({ open, className = "h-4 w-4" }) {
  return (
    <svg
      className={`${className} transition-transform duration-200 ${open ? "rotate-180" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function Avatar({ name = "", id = 0, small = false }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${COLORS[id % COLORS.length]
        } ${small ? "h-7 w-7 text-xs" : "h-10 w-10 text-sm"}`}
    >
      {name[0]?.toUpperCase() || "?"}
    </span>
  );
}

// ============================================================
// CommentForm: new comment / reply / edit
// ============================================================
function CommentForm({ initialValue = "", submitLabel, onSubmit, onCancel, isSaving, error, fieldError, autoFocus }) {
  const [body, setBody] = useState(initialValue);
  const [focused, setFocused] = useState(Boolean(autoFocus));
  const expanded = focused || body.length > 0 || Boolean(onCancel);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving || !body.trim()) return;
    const ok = await onSubmit(body.trim());
    if (ok) {
      setBody("");
      setFocused(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onFocus={() => setFocused(true)}
        rows={expanded ? 3 : 1}
        maxLength={MAX_BODY}
        disabled={isSaving}
        autoFocus={autoFocus}
        aria-label="Comment"
        placeholder="Write a comment..."
        className="w-full resize-none border-0 border-b-2 border-slate-200 bg-transparent px-1 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 disabled:opacity-60"
      />
      {expanded && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs text-red-600">{fieldError || error}</span>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">
              {body.length}/{MAX_BODY}
            </span>
            <button
              type="button"
              onClick={() => {
                setBody(initialValue);
                setFocused(false);
                onCancel?.();
              }}
              disabled={isSaving}
              className="rounded-full px-4 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !body.trim()}
              className="rounded-full bg-indigo-600 px-5 py-1.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              {isSaving ? "Saving..." : submitLabel}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

// ============================================================
// CommentItem: comment or reply
// ============================================================
function CommentItem({ comment, slug, isReply, isAuthenticated, state, dispatch }) {
  const [mode, setMode] = useState("view"); // view | reply | edit | delete
  const [showReplies, setShowReplies] = useState(false); // replies closed by default
  const { isSaving, saveError, saveFieldErrors } = state;
  const replyCount = comment.replies?.length || 0;

  const close = () => {
    setMode("view");
    dispatch(clearCommentError());
  };

  const open = (next) => {
    dispatch(clearCommentError());
    setMode(next);
  };

  const submitReply = async (body) => {
    const result = await dispatch(addComment({ slug, body, parent: comment.id }));
    const ok = addComment.fulfilled.match(result);
    if (ok) {
      setMode("view");
      setShowReplies(true); // show the new reply immediately
    }
    return ok;
  };

  const submitEdit = async (body) => {
    const result = await dispatch(editComment({ id: comment.id, body }));
    if (editComment.fulfilled.match(result)) setMode("view");
    return false;
  };

  const confirmDelete = async () => {
    const result = await dispatch(removeComment(comment.id));
    if (!removeComment.fulfilled.match(result)) setMode("view");
  };

  return (
    <div className="flex gap-3">
      <Avatar name={comment.user?.name} id={comment.user?.id} small={isReply} />

      <div className="min-w-0 flex-1">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
          <span className="text-sm font-semibold text-slate-900">{comment.user?.name}</span>
          <span>{formatDate(comment.created_at)}</span>
          {comment.is_edited && <span>· edited</span>}
        </div>

        {/* Body / edit form */}
        {mode === "edit" ? (
          <div className="mt-1">
            <CommentForm
              initialValue={comment.body}
              submitLabel="Update"
              onSubmit={submitEdit}
              onCancel={close}
              isSaving={isSaving}
              error={saveError}
              fieldError={saveFieldErrors.body}
              autoFocus
            />
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
            {comment.body}
          </p>
        )}

        {/* Actions */}
        {mode === "view" && (
          <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-slate-500">
            {!isReply && isAuthenticated && (
              <button onClick={() => open("reply")} className="rounded-full px-3 py-1 transition hover:bg-slate-100">
                Reply
              </button>
            )}
            {comment.is_owner && (
              <>
                <button onClick={() => open("edit")} className="rounded-full px-3 py-1 transition hover:bg-slate-100">
                  Edit
                </button>
                <button
                  onClick={() => open("delete")}
                  className="rounded-full px-3 py-1 transition hover:bg-red-50 hover:text-red-600"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        )}

        {/* Delete confirm */}
        {mode === "delete" && (
          <div role="alert" className="mt-2 rounded-xl bg-red-50 p-3 ring-1 ring-red-100">
            <p className="text-sm text-red-700">
              This comment will be removed{!isReply && replyCount > 0 ? " (along with its replies)" : ""}. Are you sure?
            </p>
            {saveError && <p className="mt-1 text-xs text-red-600">{saveError}</p>}
            <div className="mt-2 flex gap-2">
              <button
                onClick={confirmDelete}
                disabled={isSaving}
                className="rounded-full bg-red-600 px-4 py-1 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {isSaving ? "Deleting..." : "Yes, delete"}
              </button>
              <button
                onClick={close}
                disabled={isSaving}
                className="rounded-full px-4 py-1 text-xs font-semibold text-slate-600 hover:bg-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Reply form */}
        {mode === "reply" && (
          <div className="mt-2">
            <CommentForm
              submitLabel="Reply"
              onSubmit={submitReply}
              onCancel={close}
              isSaving={isSaving}
              error={saveError}
              fieldError={saveFieldErrors.body || saveFieldErrors.parent}
              autoFocus
            />
          </div>
        )}

        {/* Replies toggle (like YouTube) */}
        {!isReply && replyCount > 0 && (
          <>
            <button
              onClick={() => setShowReplies((s) => !s)}
              aria-expanded={showReplies}
              className="mt-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-indigo-600 transition hover:bg-indigo-50"
            >
              <Chevron open={showReplies} />
              {showReplies ? "Hide replies" : `View ${replyCount} ${replyCount === 1 ? "reply" : "replies"}`}
            </button>

            {showReplies && (
              <div className="mt-2 space-y-4">
                {comment.replies.map((reply) => (
                  <CommentItem
                    key={reply.id}
                    comment={reply}
                    slug={slug}
                    isReply
                    isAuthenticated={isAuthenticated}
                    state={state}
                    dispatch={dispatch}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Comments: collapsible section
// ============================================================
export default function Comments({ slug, initialCount = 0 }) {
  const dispatch = useDispatch();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const me = useSelector(selectUser);
  const state = useSelector(selectComments);
  const { items, page, totalPages, total, isLoading, error, isSaving, saveError, saveFieldErrors } = state;

  const [isOpen, setIsOpen] = useState(false); // closed by default

  useEffect(() => {
    dispatch(resetComments());
    dispatch(fetchComments({ slug, page: 1 }));
    return () => {
      dispatch(resetComments());
    };
  }, [dispatch, slug]);

  const submitNew = async (body) => {
    const result = await dispatch(addComment({ slug, body, parent: null }));
    return addComment.fulfilled.match(result);
  };

  const goToPage = (n) => dispatch(fetchComments({ slug, page: n }));

  // Show the post's own count while loading, then the actual total
  const shownCount = isLoading && items.length === 0 ? initialCount : total;
  const myName = me?.first_name || me?.email || "";

  return (
    <section className="mt-12">
      {/* Toggle bar */}
      <button
        onClick={() => setIsOpen((o) => !o)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
      >
        <span className="flex items-center gap-3">
          <span className="text-base font-bold text-slate-900">Comments</span>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            {shownCount}
          </span>
        </span>
        <span className="flex items-center gap-2 text-sm font-medium text-slate-500">
          {isOpen ? "Hide" : "Show"}
          <Chevron open={isOpen} className="h-5 w-5" />
        </span>
      </button>

      {isOpen && (
        <div className="mt-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
          {/* New comment */}
          {isAuthenticated ? (
            <div className="flex gap-3">
              <Avatar name={myName} id={me?.id} />
              <div className="min-w-0 flex-1">
                <CommentForm
                  submitLabel="Comment"
                  onSubmit={submitNew}
                  isSaving={isSaving}
                  error={saveError}
                  fieldError={saveFieldErrors.body}
                />
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              Please{" "}
              <Link
                to="/login"
                state={{ from: location }}
                className="font-semibold text-indigo-600 hover:text-indigo-800"
              >
                log in
              </Link>{" "}
              to comment.
            </p>
          )}

          {/* List */}
          <div className="mt-8 space-y-6">
            {error && items.length === 0 && (
              <div role="alert" className="rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
                {error}
                <button onClick={() => goToPage(page)} className="ml-3 font-semibold underline">
                  Try again
                </button>
              </div>
            )}

            {isLoading && items.length === 0 && !error && (
              <div className="animate-pulse space-y-4">
                {[0, 1].map((i) => (
                  <div key={i} className="flex gap-3">
                    <div className="h-10 w-10 rounded-full bg-slate-200" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/4 rounded bg-slate-200" />
                      <div className="h-3 w-3/4 rounded bg-slate-200" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isLoading && !error && items.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">
                No comments yet. Be the first to comment!
              </p>
            )}

            {items.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                slug={slug}
                isReply={false}
                isAuthenticated={isAuthenticated}
                state={state}
                dispatch={dispatch}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3 border-t border-slate-100 pt-5">
              <button
                onClick={() => goToPage(page - 1)}
                disabled={page <= 1 || isLoading}
                className="rounded-full px-4 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:opacity-40"
              >
                ← Previous
              </button>
              <span className="text-sm text-slate-500">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => goToPage(page + 1)}
                disabled={page >= totalPages || isLoading}
                className="rounded-full px-4 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}