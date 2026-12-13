import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import UserCard from "../components/UserCard";
import { clearSearch, searchUsers, selectUserSearch } from "../features/follows/followsSlice";

const MIN_LENGTH = 2; // backend ignores shorter queries

export default function Users() {
  const dispatch = useDispatch();
  const { items, count, isLoading, error } = useSelector(selectUserSearch);

  // The URL is the source of truth for the query
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get("q") || "").trim();

  // What the user is typing right now (URL changes only after the debounce)
  const [input, setInput] = useState(query);

  // Keep the input in sync when the URL changes (Back button)
  useEffect(() => {
    setInput(query);
  }, [query]);

  // Debounce: update the URL 400ms after the user stops typing
  useEffect(() => {
    if (input.trim() === query) return;
    const timer = setTimeout(() => {
      const value = input.trim();
      setSearchParams(value ? { q: value } : {});
    }, 400);
    return () => clearTimeout(timer);
  }, [input, query, setSearchParams]);

  // Search whenever the query in the URL changes
  useEffect(() => {
    if (query.length >= MIN_LENGTH) dispatch(searchUsers(query));
    else dispatch(clearSearch());
  }, [dispatch, query]);

  // Clear results when leaving the page
  useEffect(() => () => dispatch(clearSearch()), [dispatch]);

  const isTooShort = query.length < MIN_LENGTH;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Find people</h1>
      <p className="mt-1 text-sm text-slate-500">Search writers by name and follow them.</p>

      <input
        type="search"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        maxLength={50}
        autoFocus
        aria-label="Search users"
        placeholder="Search by name..."
        className="mt-6 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
      />

      <div className="mt-6 space-y-2" aria-live="polite">
        {isTooShort && (
          <p className="py-10 text-center text-sm text-slate-500">
            Type at least {MIN_LENGTH} characters to search.
          </p>
        )}

        {!isTooShort && error && (
          <div role="alert" className="rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
            {error}
            <button onClick={() => dispatch(searchUsers(query))} className="ml-3 font-semibold underline">
              Try again
            </button>
          </div>
        )}

        {!isTooShort && isLoading && items.length === 0 && !error && (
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

        {!isTooShort && !isLoading && !error && items.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500">No users found for "{query}".</p>
        )}

        {!isTooShort && items.length > 0 && (
          <>
            <p className="text-xs text-slate-400">
              {count} {count === 1 ? "result" : "results"}
            </p>
            <div className={`space-y-2 transition-opacity ${isLoading ? "opacity-50" : "opacity-100"}`}>
              {items.map((user) => (
                <UserCard key={user.id} user={user} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}