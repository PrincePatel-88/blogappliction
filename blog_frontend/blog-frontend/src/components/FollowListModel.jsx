import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { clearList, fetchFollowList, selectFollowList } from "../features/follows/followsSlice";
import UserCard from "./UserCard";

export default function FollowListModal({ userId, direction, onClose }) {
  const dispatch = useDispatch();
  const { items, page, totalPages, isLoading, error } = useSelector(selectFollowList);

  const title = direction === "followers" ? "Followers" : "Following";

  // Load page 1 when the modal opens (or when the list type / user changes)
  useEffect(() => {
    dispatch(fetchFollowList({ id: userId, direction, page: 1 }));
    return () => {
      dispatch(clearList());
    };
  }, [dispatch, userId, direction]);

  // Close on Esc
  useEffect(() => {
    const onKeyDown = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Lock page scroll while the modal is open
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const goToPage = (n) => dispatch(fetchFollowList({ id: userId, direction, page: n }));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose} // click on the dark area closes the modal
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()} // clicks inside the box must not close it
        className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {error && items.length === 0 && (
            <div role="alert" className="rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
              {error}
              <button onClick={() => goToPage(page)} className="ml-3 font-semibold underline">
                Try again
              </button>
            </div>
          )}

          {isLoading && items.length === 0 && !error && (
            <div className="animate-pulse space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <div className="h-11 w-11 rounded-full bg-slate-200" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/3 rounded bg-slate-200" />
                    <div className="h-3 w-1/2 rounded bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isLoading && !error && items.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">
              {direction === "followers" ? "No followers yet." : "Not following anyone yet."}
            </p>
          )}

          {items.map((user) => (
            <UserCard key={user.id} user={user} onNavigate={onClose} />
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 border-t border-slate-200 bg-white px-4 py-3">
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
    </div>
  );
}