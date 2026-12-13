import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import PostCard from "../components/PostCard";
import {
  fetchCategories,
  fetchPosts,
  selectCategories,
  selectList,
} from "../features/posts/postsSlice";

// Blurry card-like box shown while loading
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

export default function PostList() {
  const dispatch = useDispatch();
  const { items, page, totalPages, isLoading, error } = useSelector(selectList);
  const categories = useSelector(selectCategories);

  // URL filters: this is the source of truth
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const ordering = searchParams.get("ordering") || "latest";
  const currentPage = Number(searchParams.get("page")) || 1;

  // Local typing value of the search box (URL doesn't change on every keystroke)
  const [searchInput, setSearchInput] = useState(search);

  // Sync input when a filter changes in the URL (such as via the Back button)
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // Fetch categories only once
  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  // Fetch posts again when filters or page change
  useEffect(() => {
    dispatch(fetchPosts({ search, category, ordering, page: currentPage }));
  }, [dispatch, search, category, ordering, currentPage]);

  // Helper: update URL params. Remove if value is empty
  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next);
  };

  // Debounce: apply search only after the user stops typing for 400ms
  useEffect(() => {
    if (searchInput.trim() === search) return;
    const timer = setTimeout(() => {
      updateParams({ search: searchInput.trim(), page: "" }); // start from page 1 for a new search
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const changeFilter = (key, value) => updateParams({ [key]: value, page: "" });

  const goToPage = (n) => {
    updateParams({ page: n > 1 ? String(n) : "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearchParams({});
  };

  const hasFilters = Boolean(search || category || ordering !== "latest");

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* ================= HERO BANNER ================= */}
      <div className="relative isolate overflow-hidden rounded-2xl bg-slate-900 shadow-lg shadow-slate-300/50 sm:rounded-3xl">
        <img
          src="https://images.unsplash.com/photo-1514466256797-efd55fa1bf4e?q=80&w=1920&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-center"
        />
        {/* readability overlays */}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/85 via-slate-950/50 to-slate-950/10" />
        <div className="absolute inset-0 -z-10 bg-[#8a5466]/15 mix-blend-multiply" />

        <div className="flex min-h-[16rem] flex-col justify-center px-6 py-8 sm:min-h-[22rem] sm:px-10 sm:py-12 lg:min-h-[28rem] lg:px-14 xl:min-h-[32rem]">
          <h1 className="max-w-xl font-serif text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
            Latest Posts
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-white/80 sm:text-base sm:leading-7">
            Read blogs written by everyone
          </p>
        </div>
      </div>

      {/* ================= FILTERS ================= */}
      <div className="mt-6 grid grid-cols-1 gap-2.5 rounded-xl bg-white p-2.5 ring-1 ring-slate-200 sm:grid-cols-3">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search posts..."
          aria-label="Search"
          className="w-full rounded-lg border border-transparent bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition hover:bg-slate-100 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15 sm:col-span-1"
        />

        <select
          value={category}
          onChange={(e) => changeFilter("category", e.target.value)}
          aria-label="Category"
          className="w-full cursor-pointer rounded-lg border border-transparent bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 outline-none transition hover:bg-slate-100 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={ordering}
          onChange={(e) => changeFilter("ordering", e.target.value === "latest" ? "" : e.target.value)}
          aria-label="Sort"
          className="w-full cursor-pointer rounded-lg border border-transparent bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 outline-none transition hover:bg-slate-100 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15"
        >
          <option value="latest">Newest</option>
          <option value="popular">Most popular</option>
          <option value="oldest">Oldest</option>
        </select>
      </div>

      {/* ================= CONTENT ================= */}
      <div className="mt-6">
        {/* Error (when there are no items) */}
        {error && items.length === 0 && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              onClick={() => dispatch(fetchPosts({ search, category, ordering, page: currentPage }))}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-200 active:scale-[0.98]"
            >
              Try again
            </button>
          </div>
        )}

        {/* Loading skeleton (first time, or on an empty list) */}
        {isLoading && items.length === 0 && !error && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !error && items.length === 0 && (
          <div className="rounded-2xl bg-white p-10 text-center ring-1 ring-slate-200">
            <p className="text-lg font-semibold text-slate-900">No posts found</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              {hasFilters ? "Try changing the filters." : "No posts have been published yet."}
            </p>
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="mt-5 rounded-lg bg-[#9a6672] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Posts grid. Old cards appear dimmed while a new page is loading */}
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

        {/* ================= PAGINATION ================= */}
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