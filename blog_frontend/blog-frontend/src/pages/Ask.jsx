import AskAI from "../components/AskAi";

export default function Ask() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Ask AI
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Ask anything about the blogs on this site. Answers come only from published posts,
          with links to the sources.
        </p>
      </div>

      {/* No postSlug = search across all published blogs. defaultOpen = no toggle bar */}
      <div className="mt-8">
        <AskAI defaultOpen />
      </div>
    </div>
  );
}