import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { askAi, newConversationId } from "../api/askAi";
import { selectIsAuthenticated } from "../features/auth/authSlice";

const MAX_QUESTION = 500;

const SUGGESTIONS_POST = ["Summarize this blog", "What are the key points?", "Who is this blog for?"];
const SUGGESTIONS_ALL = ["Which blogs talk about Django?", "Summarize the latest posts", "What topics are covered?"];

function SparkIcon({ className = "h-5 w-5" }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"
      />
    </svg>
  );
}

export default function AskAI({ postSlug, defaultOpen = false }) {
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState([]); // { role, text, sources?, isError? }
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [conversationId, setConversationId] = useState(() => newConversationId());

  const abortRef = useRef(null);
  const bottomRef = useRef(null);

  // Stop any running request when the component unmounts
  useEffect(() => () => abortRef.current?.abort(), []);

  // A different post means a different chat
  useEffect(() => {
    abortRef.current?.abort();
    setMessages([]);
    setIsStreaming(false);
    setConversationId(newConversationId());
  }, [postSlug]);

  // Keep the newest message in view
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  // Update the last (assistant) message
  const patchLast = (changes) =>
    setMessages((prev) => prev.map((m, i) => (i === prev.length - 1 ? { ...m, ...changes } : m)));

  const send = async (text) => {
    const question = text.trim();
    if (!question || isStreaming) return;

    setInput("");
    setIsStreaming(true);
    // User message + an empty assistant message that tokens fill in
    setMessages((prev) => [...prev, { role: "user", text: question }, { role: "assistant", text: "" }]);

    const controller = new AbortController();
    abortRef.current = controller;

    await askAi(
      { question, postSlug, conversationId },
      {
        onToken: (token) =>
          setMessages((prev) =>
            prev.map((m, i) => (i === prev.length - 1 ? { ...m, text: m.text + token } : m))
          ),
        // The final answer is authoritative: it replaces whatever was streamed
        onFinal: ({ answer, sources }) => patchLast({ text: answer, sources }),
        onError: (message) => patchLast({ text: message, isError: true }),
      },
      controller.signal
    );

    setIsStreaming(false);
  };

  const stop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((m, i) => (i === prev.length - 1 && !m.text ? { ...m, text: "Stopped.", isError: true } : m))
    );
  };

  const clearChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setIsStreaming(false);
    setConversationId(newConversationId()); // fresh backend memory too
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  const suggestions = postSlug ? SUGGESTIONS_POST : SUGGESTIONS_ALL;

  return (
    <section className={postSlug ? "mt-8" : ""}>
      {/* Toggle bar */}
      {!defaultOpen && (
        <button
          onClick={() => setIsOpen((o) => !o)}
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between rounded-xl bg-gradient-to-r from-[#9a6672] to-[#8a5466] px-4 py-3 text-left text-white shadow-md shadow-[#9a6672]/25 transition hover:from-[#85535f] hover:to-[#734555] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.995]"
        >
          <span className="flex items-center gap-2.5">
            <SparkIcon className="h-[18px] w-[18px]" />
            <span className="text-sm font-semibold sm:text-[15px]">Ask AI about this post</span>
          </span>
          <span className="text-[13px] font-medium text-white/80">{isOpen ? "Hide" : "Open"}</span>
        </button>
      )}

      {isOpen && (
        <div className="mt-3 overflow-hidden rounded-2xl bg-white shadow-sm shadow-slate-200/60 ring-1 ring-slate-200">
          {!isAuthenticated ? (
            <p className="p-5 text-sm text-slate-600">
              Please{" "}
              <Link
                to="/login"
                state={{ from: location }}
                className="font-semibold text-[#9a6672] transition hover:text-[#85535f]"
              >
                log in
              </Link>{" "}
              to use Ask AI.
            </p>
          ) : (
            <>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                <p className="text-xs text-slate-500">
                  Answers come only from {postSlug ? "this post" : "published blogs"}.
                </p>
                {messages.length > 0 && (
                  <button
                    onClick={clearChat}
                    className="rounded-full px-3 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/30"
                  >
                    Clear chat
                  </button>
                )}
              </div>

              {/* Messages */}
              <div className="max-h-[24rem] min-h-[7rem] space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
                {messages.length === 0 && (
                  <div>
                    <p className="text-[13px] text-slate-500">Try asking:</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {suggestions.map((s) => (
                        <button
                          key={s}
                          onClick={() => send(s)}
                          className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, i) => {
                  const isLast = i === messages.length - 1;
                  const isUser = m.role === "user";
                  return (
                    <div key={i} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed sm:text-sm ${isUser
                            ? "rounded-br-md bg-[#9a6672] text-white shadow-sm"
                            : m.isError
                              ? "rounded-bl-md bg-red-50 text-red-700 ring-1 ring-red-100"
                              : "rounded-bl-md bg-slate-100 text-slate-800"
                          }`}
                      >
                        {/* Text is rendered as plain text (React escapes it), never as HTML */}
                        <p className="whitespace-pre-wrap break-words">
                          {m.text}
                          {!isUser && isLast && isStreaming && !m.text && (
                            <span className="inline-flex gap-1" aria-label="Thinking">
                              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:150ms]" />
                              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:300ms]" />
                            </span>
                          )}
                        </p>

                        {/* Sources */}
                        {m.sources?.length > 0 && (
                          <div className="mt-2.5 border-t border-slate-200 pt-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Sources</p>
                            <ul className="mt-1 space-y-1">
                              {m.sources.map((s) => (
                                <li key={s.post_id}>
                                  <Link
                                    to={`/posts/${s.slug}`}
                                    className="text-xs font-medium text-[#9a6672] transition hover:text-[#85535f] hover:underline"
                                  >
                                    {s.title}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <div className="border-t border-slate-100 bg-slate-50/50 p-3">
                <div className="flex items-end gap-2">
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    maxLength={MAX_QUESTION}
                    disabled={isStreaming}
                    aria-label="Your question"
                    placeholder="Ask a question..."
                    className="max-h-32 min-h-[2.5rem] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition hover:border-slate-300 focus:border-[#9a6672] focus:ring-4 focus:ring-[#9a6672]/15 disabled:cursor-not-allowed disabled:bg-slate-100"
                  />
                  {isStreaming ? (
                    <button
                      onClick={stop}
                      className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300 active:scale-[0.98]"
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      onClick={() => send(input)}
                      disabled={!input.trim()}
                      className="rounded-xl bg-[#9a6672] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
                    >
                      Send
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-right text-[11px] text-slate-400">
                  {input.length}/{MAX_QUESTION} · Enter to send, Shift+Enter for a new line
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}