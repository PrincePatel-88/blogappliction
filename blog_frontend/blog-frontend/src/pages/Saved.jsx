import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import PostCard from "../components/PostCard";
import { clearSaved, fetchSaved, selectSaved } from "../features/bookmarks/bookmarksSlice";

export default function Saved() {
  const dispatch = useDispatch();
  const { items, page, totalPages, isLoading, error } = useSelector(selectSaved);

  useEffect(() => {
    dispatch(fetchSaved({ page: 1 }));
    return () => {
      dispatch(clearSaved());
    };
  }, [dispatch]);

  const goToPage = (n) => {
    dispatch(fetchSaved({ page: n }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Saved posts</h1>
      <p className="mt-1 text-sm text-slate-500">Only you can see this list.</p>

      <div className="mt-6">
        {error && items.length === 0 && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              onClick={() => goToPage(page)}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-200 active:scale-[0.98]"
            >
              Try again
            </button>
          </div>
        )}

        {isLoading && items.length === 0 && !error && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                <div className="aspect-[16/9] bg-slate-200" />
                <div className="space-y-2.5 p-4">
                  <div className="h-4 w-4/5 rounded-full bg-slate-200" />
                  <div className="h-3 w-full rounded-full bg-slate-200" />
                  <div className="h-3 w-2/3 rounded-full bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && !error && items.length === 0 && (
          <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-slate-200">
            <p className="text-lg font-semibold text-slate-900">No saved posts yet</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              Tap the bookmark icon on any post to save it.
            </p>
            <Link
              to="/"
              className="mt-5 inline-block rounded-lg bg-[#9a6672] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
            >
              Browse posts
            </Link>
          </div>
        )}

        {items.length > 0 && (
          <div
            className={`grid grid-cols-1 gap-5 transition-opacity duration-300 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${isLoading ? "opacity-50" : "opacity-100"
              }`}
          >
            {items.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="mt-10 flex items-center justify-center gap-3">
            <button
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1 || isLoading}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:hover:text-slate-700"
            >
              ← Previous
            </button>
            <span className="rounded-full bg-slate-100 px-3.5 py-1.5 text-sm font-medium text-slate-600">
              Page {page} / {totalPages}
            </span>
            <button
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages || isLoading}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:hover:text-slate-700"
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}