import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import PostCard from "../components/PostCard";
import { fetchMyPosts, selectMyList } from "../features/posts/postsSlice";

// Tabs: value matches the backend ?status= ("" = all)
const TABS = [
  { value: "", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
];

// Empty message for each tab
const EMPTY_TEXT = {
  "": "You haven't written any posts yet.",
  published: "There are no published posts.",
  draft: "There are no drafts.",
};

function SkeletonCard() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
      <div className="aspect-[16/9] bg-slate-200" />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-4/5 rounded-full bg-slate-200" />
        <div className="h-3 w-full rounded-full bg-slate-200" />
        <div className="h-3 w-2/3 rounded-full bg-slate-200" />
        <div className="flex items-center gap-2.5 pt-3">
          <div className="h-8 w-8 rounded-full bg-slate-200" />
          <div className="h-3 w-1/3 rounded-full bg-slate-200" />
        </div>
      </div>
    </div>
  );
}

export default function MyPosts() {
  const dispatch = useDispatch();
  const { items, page, totalPages, isLoading, error } = useSelector(selectMyList);

  // URL is the source of truth
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get("status") || "";
  const search = searchParams.get("search") || "";
  const currentPage = Number(searchParams.get("page")) || 1;

  const [searchInput, setSearchInput] = useState(search);

  // Sync input when URL changes (Back button)
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // Fetch posts again when filters or page change
  useEffect(() => {
    dispatch(fetchMyPosts({ status, search, page: currentPage }));
  }, [dispatch, status, search, currentPage]);

  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next);
  };

  // Debounce: apply search only after typing pauses for 400ms
  useEffect(() => {
    if (searchInput.trim() === search) return;
    const timer = setTimeout(() => {
      updateParams({ search: searchInput.trim(), page: "" });
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const goToPage = (n) => {
    updateParams({ page: n > 1 ? String(n) : "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const hasSearch = Boolean(search);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Heading + new post button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">My Posts</h1>
          <p className="mt-1 text-sm text-slate-500">Only posts written by you</p>
        </div>
        <Link
          to="/posts/new"
          className="rounded-lg bg-[#9a6672] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
        >
          + Write a new post
        </Link>
      </div>

      {/* Tabs + search */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl bg-white p-2.5 ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" className="flex gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              role="tab"
              aria-selected={status === tab.value}
              onClick={() => updateParams({ status: tab.value, page: "" })}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 ${status === tab.value
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search in my posts..."
          aria-label="Search"
          className="w-full rounded-lg border border-transparent bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition hover:bg-slate-100 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15 sm:w-72"
        />
      </div>

      <div className="mt-6">
        {/* Error */}
        {error && items.length === 0 && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              onClick={() => dispatch(fetchMyPosts({ status, search, page: currentPage }))}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-200 active:scale-[0.98]"
            >
              Try again
            </button>
          </div>
        )}

        {/* Skeleton */}
        {isLoading && items.length === 0 && !error && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* Empty */}
        {!isLoading && !error && items.length === 0 && (
          <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-slate-200">
            <p className="text-lg font-semibold text-slate-900">
              {hasSearch ? "Nothing found from search" : EMPTY_TEXT[status]}
            </p>
            {!hasSearch && status !== "published" && (
              <Link
                to="/posts/new"
                className="mt-5 inline-block rounded-lg bg-[#9a6672] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
              >
                Write the first post
              </Link>
            )}
          </div>
        )}

        {/* Grid */}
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

        {/* Pagination */}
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