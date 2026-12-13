import { useEffect, useRef, useState } from "react";
import PostCard from "../components/PostCard";
import { fetchForYou, recommendBlogs } from "../api/recommendAi";

const EXAMPLES = ["Best blog to understand E=mc²", "Beginner tips for cricket", "Something about Django"];

function Spinner() {
  return (
    <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[#9a6672] border-t-transparent" />
  );
}

// One recommendation: reason on top, then the normal post card
function RecommendedItem({ item }) {
  return (
    <div className="flex flex-col">
      <div className="mb-2 flex items-start gap-2 rounded-xl bg-[#9a6672]/10 px-3 py-2 text-xs leading-5 text-[#6e3f4d] ring-1 ring-[#9a6672]/15">
        {item.match != null && (
          <span className="shrink-0 rounded-full bg-[#9a6672] px-2 py-0.5 font-semibold text-white shadow-sm">
            {item.match}% match
          </span>
        )}
        <span>{item.reason}</span>
      </div>
      <PostCard post={item.post} />
    </div>
  );
}

export default function Recommend() {
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | working | done
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [forYou, setForYou] = useState([]);
  const [forYouLoading, setForYouLoading] = useState(true);

  const abortRef = useRef(null);

  // Stop a running request when leaving the page
  useEffect(() => () => abortRef.current?.abort(), []);

  // Load the "For you" feed once
  useEffect(() => {
    let cancelled = false;
    fetchForYou()
      .then((items) => !cancelled && setForYou(items))
      .catch(() => { }) // the feed is optional: stay quiet on failure
      .finally(() => !cancelled && setForYouLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (text) => {
    const q = text.trim();
    if (q.length < 2 || phase === "working") return;

    const controller = new AbortController();
    abortRef.current = controller;
    setQuery(q);
    setPhase("working");
    setProgress("Starting...");
    setResults([]);
    setMessage("");
    setError("");

    await recommendBlogs(
      q,
      {
        onProgress: (m) => setProgress(m),
        onResult: ({ results: items, message: msg }) => {
          setResults(items);
          setMessage(msg);
          setPhase("done");
        },
        onError: (m) => {
          setError(m);
          setPhase("done");
        },
      },
      controller.signal
    );
  };

  const stop = () => {
    abortRef.current?.abort();
    setPhase("idle");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    run(query);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Find a blog</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">
          Tell the AI what you want to read. It searches published blogs and ranks the best matches.
        </p>
      </div>

      {/* Search */}
      <form onSubmit={handleSubmit} className="mx-auto mt-6 flex max-w-2xl flex-col gap-2 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={200}
          disabled={phase === "working"}
          aria-label="What do you want to read?"
          placeholder="e.g. Best blog to understand E=mc²"
          className="w-full flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition hover:border-slate-300 focus:border-[#9a6672] focus:ring-4 focus:ring-[#9a6672]/15 disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        {phase === "working" ? (
          <button
            type="button"
            onClick={stop}
            className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300 active:scale-[0.98]"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={query.trim().length < 2}
            className="rounded-xl bg-[#9a6672] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            Recommend
          </button>
        )}
      </form>

      {phase === "idle" && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => run(ex)}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {/* Working */}
      {phase === "working" && (
        <div
          className="mx-auto mt-6 flex max-w-2xl items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200"
          aria-live="polite"
        >
          <Spinner />
          <p className="text-sm font-medium text-slate-900">{progress}</p>
        </div>
      )}

      {/* Error */}
      {phase === "done" && error && (
        <div
          role="alert"
          className="mx-auto mt-6 max-w-2xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* No match */}
      {phase === "done" && !error && results.length === 0 && (
        <div className="mx-auto mt-6 max-w-2xl rounded-2xl bg-white p-8 text-center ring-1 ring-slate-200">
          <p className="text-lg font-semibold text-slate-900">No matching blog</p>
          <p className="mt-1 text-sm text-slate-500">{message || "I could not find a blog about this topic yet."}</p>
        </div>
      )}

      {/* Results */}
      {phase === "done" && results.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">Recommended for "{query}"</h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((item) => (
              <RecommendedItem key={item.post.id} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* For you */}
      <section className="mt-12">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">For you</h2>
        <p className="mt-1 text-sm text-slate-500">Based on your likes, saves and the people you follow.</p>

        {forYouLoading ? (
          <p className="mt-5 text-sm text-slate-400">Loading...</p>
        ) : forYou.length === 0 ? (
          <p className="mt-5 rounded-2xl bg-white p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200">
            Nothing to suggest yet. Like or save a few posts and follow some writers.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {forYou.map((item) => (
              <RecommendedItem key={item.post.id} item={item} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}