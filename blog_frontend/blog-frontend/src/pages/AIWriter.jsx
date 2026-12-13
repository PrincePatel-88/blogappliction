import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { decideWriter, newSessionId, reviseWriter, startWriter } from "../api/writerAi";

const TONES = [
  { value: "professional", label: "Professional" },
  { value: "casual", label: "Casual" },
  { value: "educational", label: "Educational" },
  { value: "storytelling", label: "Storytelling" },
];
const LENGTHS = [
  { value: "short", label: "Short (3 sections)" },
  { value: "medium", label: "Medium (4 sections)" },
  { value: "long", label: "Long (6 sections)" },
];
const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // same limit as the backend
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const selectClass =
  "mt-1.5 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition hover:border-slate-300 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15 disabled:cursor-not-allowed disabled:bg-slate-100";

function Spinner({ className = "h-5 w-5" }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-[#9a6672] border-t-transparent ${className}`}
    />
  );
}

export default function AIWriter() {
  const [phase, setPhase] = useState("form"); // form | working | review | done
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("professional");
  const [length, setLength] = useState("medium");

  const [sessionId, setSessionId] = useState(null);
  const [progress, setProgress] = useState([]); // list of progress messages
  const [draft, setDraft] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const [feedback, setFeedback] = useState("");
  const [postStatus, setPostStatus] = useState("draft");
  const [coverImage, setCoverImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [imageError, setImageError] = useState("");
  const [isDeciding, setIsDeciding] = useState(false); // approve/cancel in progress

  const abortRef = useRef(null);

  // Stop any running stream when the page is closed
  useEffect(() => () => abortRef.current?.abort(), []);

  // Local preview of the chosen image (and free the memory afterwards)
  useEffect(() => {
    if (!coverImage) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverImage);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverImage]);

  // Warn before leaving while a draft is waiting for review
  useEffect(() => {
    if (phase !== "review" && phase !== "working") return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const resetAll = () => {
    abortRef.current?.abort();
    setPhase("form");
    setSessionId(null);
    setProgress([]);
    setDraft(null);
    setResult(null);
    setError("");
    setFeedback("");
    setPostStatus("draft");
    setCoverImage(null);
    setImageError("");
    setIsDeciding(false);
  };

  // Handlers shared by start and revise streams
  const runStream = async (call, fallbackPhase) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setError("");
    setProgress([]);
    setPhase("working");

    let finished = false; // did the stream end with draft / done / error?
    await call(
      {
        onProgress: (message) => setProgress((prev) => [...prev, message]),
        onDraft: (d) => {
          finished = true;
          setDraft(d);
          setPhase("review");
        },
        onDone: (r) => {
          finished = true;
          setResult(r);
          setPhase("done");
        },
        onError: (message) => {
          finished = true;
          setError(message);
          setPhase(fallbackPhase);
        },
      },
      controller.signal
    );

    // Stream closed without a final event (connection dropped)
    if (!finished && !controller.signal.aborted) {
      setError("The connection was interrupted. Please try again.");
      setPhase(fallbackPhase);
    }
  };

  const handleStart = (e) => {
    e.preventDefault();
    if (topic.trim().length < 5) {
      setError("Please enter a topic with at least 5 characters.");
      return;
    }
    const id = newSessionId();
    setSessionId(id);
    setDraft(null);
    runStream(
      (handlers, signal) =>
        startWriter({ sessionId: id, topic: topic.trim(), tone, length }, handlers, signal),
      "form"
    );
  };

  const handleStop = () => {
    abortRef.current?.abort();
    resetAll();
  };

  const handleRevise = () => {
    if (!feedback.trim()) return;
    const text = feedback.trim();
    setFeedback("");
    runStream(
      (handlers, signal) => reviseWriter({ sessionId, feedback: text }, handlers, signal),
      draft ? "review" : "form" // on failure, go back to the old draft
    );
  };

  const handleApprove = async () => {
    if (isDeciding) return;
    setIsDeciding(true);
    setError("");
    try {
      const r = await decideWriter({ sessionId, action: "approve", status: postStatus, coverImage });
      setResult(r);
      setPhase("done");
    } catch (err) {
      setError(err.message);
    } finally {
      setIsDeciding(false);
    }
  };

  const handleCancel = async () => {
    if (isDeciding) return;
    setIsDeciding(true);
    try {
      await decideWriter({ sessionId, action: "cancel" });
    } catch {
      // Even if this fails, nothing was saved, so just reset the page
    }
    resetAll();
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setImageError("Only JPG, PNG or WEBP images are allowed.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setImageError("Image must be smaller than 2 MB.");
      return;
    }
    setImageError("");
    setCoverImage(file);
  };

  const canRevise = draft && draft.revisions < draft.max_revisions;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">AI Blog Writer</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">
          Give a topic, review the draft, and publish only when you approve. Nothing is saved without your
          permission.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* ================= FORM ================= */}
      {phase === "form" && (
        <form
          onSubmit={handleStart}
          className="mt-6 space-y-5 rounded-2xl bg-white p-5 shadow-sm shadow-slate-200/60 ring-1 ring-slate-200 sm:p-7"
        >
          <div>
            <label htmlFor="topic" className="block text-sm font-medium text-slate-800">
              Topic
            </label>
            <textarea
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="e.g. Why cricket balls swing, and how bowlers use it"
              className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition hover:border-slate-300 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15"
            />
            <p className="mt-1.5 text-right text-xs text-slate-400">{topic.length}/300</p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tone" className="block text-sm font-medium text-slate-800">
                Tone
              </label>
              <select id="tone" value={tone} onChange={(e) => setTone(e.target.value)} className={selectClass}>
                {TONES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="length" className="block text-sm font-medium text-slate-800">
                Length
              </label>
              <select id="length" value={length} onChange={(e) => setLength(e.target.value)} className={selectClass}>
                {LENGTHS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={topic.trim().length < 5}
            className="w-full rounded-xl bg-[#9a6672] px-4 py-3 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            Generate blog
          </button>
        </form>
      )}

      {/* ================= WORKING ================= */}
      {phase === "working" && (
        <div
          className="mt-6 rounded-2xl bg-white p-5 shadow-sm shadow-slate-200/60 ring-1 ring-slate-200 sm:p-7"
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            <Spinner />
            <p className="text-sm font-medium text-slate-900">
              {progress[progress.length - 1] || "Starting..."}
            </p>
          </div>
          {progress.length > 1 && (
            <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-500">
              {progress.slice(0, -1).map((message, i) => (
                <li key={i}>✓ {message}</li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-slate-400">This can take 1 to 3 minutes on a local model.</p>
          <button
            onClick={handleStop}
            className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300 active:scale-[0.98]"
          >
            Stop
          </button>
        </div>
      )}

      {/* ================= REVIEW ================= */}
      {phase === "review" && draft && (
        <div className="mt-6 space-y-4">
          {/* Draft preview */}
          <article className="rounded-2xl bg-white p-5 shadow-sm shadow-slate-200/60 ring-1 ring-slate-200 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9a6672]">
              Draft preview · revision {draft.revisions}/{draft.max_revisions}
            </p>
            <h2 className="mt-2 break-words text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
              {draft.title}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {draft.category && (
                <span className="rounded-full bg-[#9a6672]/10 px-3 py-1 text-[11px] font-semibold text-[#8a5466]">
                  {draft.category}
                </span>
              )}
              {draft.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  #{tag}
                </span>
              ))}
            </div>
            {draft.excerpt && <p className="mt-4 text-sm italic leading-6 text-slate-500">{draft.excerpt}</p>}

            {preview && (
              <img
                src={preview}
                alt="Cover preview"
                className="mt-5 aspect-video w-full rounded-xl object-cover ring-1 ring-slate-200"
              />
            )}

            {/* Plain text, React escapes it (no HTML from the model is ever rendered) */}
            <div className="mt-5 whitespace-pre-wrap break-words font-serif text-base leading-7 text-slate-700">
              {draft.content}
            </div>
          </article>

          {/* Cover image */}
          <div className="rounded-2xl bg-white p-5 shadow-sm shadow-slate-200/60 ring-1 ring-slate-200">
            <p className="text-sm font-semibold text-slate-900">Cover image (optional)</p>
            <p className="mt-1 text-xs text-slate-500">The AI cannot create images, so upload your own.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus-within:ring-4 focus-within:ring-[#9a6672]/20">
                {coverImage ? "Change image" : "Choose image"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFile}
                  disabled={isDeciding}
                  className="hidden"
                />
              </label>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage(null)}
                  className="rounded text-[13px] font-medium text-red-600 transition hover:text-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                >
                  Remove
                </button>
              )}
              <span className="text-xs text-slate-400">JPG, PNG, WEBP · max 2 MB</span>
            </div>
            {imageError && <p className="mt-2 text-xs text-red-600">{imageError}</p>}
          </div>

          {/* Revise */}
          <div className="rounded-2xl bg-white p-5 shadow-sm shadow-slate-200/60 ring-1 ring-slate-200">
            <label htmlFor="feedback" className="text-sm font-semibold text-slate-900">
              Want changes?
            </label>
            <textarea
              id="feedback"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={2}
              maxLength={500}
              disabled={!canRevise || isDeciding}
              placeholder={
                canRevise ? "e.g. Make it shorter and add a real-life example" : "Revision limit reached"
              }
              className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition hover:border-slate-300 focus:border-[#9a6672] focus:bg-white focus:ring-4 focus:ring-[#9a6672]/15 disabled:cursor-not-allowed disabled:bg-slate-100"
            />
            <button
              onClick={handleRevise}
              disabled={!canRevise || !feedback.trim() || isDeciding}
              className="mt-3 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:hover:text-slate-700"
            >
              Revise draft
            </button>
          </div>

          {/* Permission */}
          <div className="rounded-2xl bg-[#9a6672]/10 p-5 ring-1 ring-[#9a6672]/20">
            <p className="text-sm font-semibold text-slate-900">The blog is ready. Do you want to save it?</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="postStatus"
                  checked={postStatus === "draft"}
                  onChange={() => setPostStatus("draft")}
                  className="h-4 w-4 cursor-pointer accent-[#9a6672]"
                />
                Save as draft (only me)
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="postStatus"
                  checked={postStatus === "published"}
                  onChange={() => setPostStatus("published")}
                  className="h-4 w-4 cursor-pointer accent-[#9a6672]"
                />
                Publish now (everyone)
              </label>
            </div>
            <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                onClick={handleCancel}
                disabled={isDeciding}
                className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                No, discard
              </button>
              <button
                onClick={handleApprove}
                disabled={isDeciding}
                className="rounded-lg bg-[#9a6672] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
              >
                {isDeciding ? "Saving..." : postStatus === "published" ? "Yes, publish" : "Yes, save draft"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DONE ================= */}
      {phase === "done" && result && (
        <div className="mt-6 rounded-2xl bg-white p-8 text-center shadow-sm shadow-slate-200/60 ring-1 ring-slate-200">
          {result.status === "saved" ? (
            <>
              <p className="text-5xl">🎉</p>
              <h2 className="mt-4 text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                {result.post_status === "published" ? "Your post is published!" : "Saved as a draft"}
              </h2>
              <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                <Link
                  to={`/posts/${result.slug}`}
                  className="rounded-lg bg-[#9a6672] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
                >
                  View post
                </Link>
                <Link
                  to="/my-posts"
                  className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20"
                >
                  My posts
                </Link>
                <button
                  onClick={resetAll}
                  className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 active:scale-[0.98]"
                >
                  Write another
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">Nothing was saved</h2>
              <p className="mt-2 text-sm text-slate-500">{result.reason || "The draft was discarded."}</p>
              <button
                onClick={resetAll}
                className="mt-6 rounded-lg bg-[#9a6672] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98]"
              >
                Start again
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}