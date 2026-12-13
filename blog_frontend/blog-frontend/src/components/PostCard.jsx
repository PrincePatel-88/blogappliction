import { Link } from "react-router-dom";
import LikeButton from "./LikeButton";
import SaveButton from "./SaveButton"; // NEW

const COLORS = ["bg-indigo-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-sky-600", "bg-violet-600"];

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function imageUrl(path) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/api\/?$/, "");
  return `${base}${path}`;
}

export default function PostCard({ post }) {
  const cover = imageUrl(post.cover_image);
  const isDraft = post.status === "draft";
  const date = formatDate(post.published_at || post.created_at);
  const authorName = post.author?.name || "";
  const authorId = post.author?.id;
  const avatarColor = COLORS[(authorId || 0) % COLORS.length];

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-300/40 hover:ring-slate-300">
      {/* Cover */}
      <Link
        to={`/posts/${post.slug}`}
        className="relative block aspect-[16/9] overflow-hidden bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#9a6672]/40"
      >
        {cover ? (
          <img
            src={cover}
            alt={post.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#c4917b] via-[#a8727c] to-[#8a5466]">
            <span className="font-serif text-5xl font-bold text-white/80">{post.title?.[0]?.toUpperCase()}</span>
          </div>
        )}

        {/* Badges on the image */}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {post.category && (
            <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#8a5466] shadow-sm backdrop-blur">
              {post.category.name}
            </span>
          )}
          {isDraft && (
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950 shadow-sm">
              Draft
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <h2 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900">
          <Link
            to={`/posts/${post.slug}`}
            className="rounded transition-colors hover:text-[#9a6672] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
          >
            {post.title}
          </Link>
        </h2>

        <p className="mt-1.5 line-clamp-2 flex-1 text-[13px] leading-relaxed text-slate-500">{post.excerpt}</p>

        {/* Author: click opens the public profile */}
        <div className="mt-4">
          <Link
            to={`/users/${authorId}`}
            aria-label={`View ${authorName}'s profile`}
            className="group/author flex min-w-0 items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${avatarColor}`}
            >
              {authorName[0]?.toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-slate-800 transition-colors group-hover/author:text-[#9a6672]">
                {authorName}
              </span>
              <span className="block truncate text-[11px] text-slate-500">
                {date} · {post.reading_time} min read
              </span>
            </span>
          </Link>
        </div>

        {/* Stats */}
        <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-500">
          <LikeButton post={post} />
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1" title="Comments">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8M8 14h5m-9 6l3-3h10a3 3 0 003-3V7a3 3 0 00-3-3H7a3 3 0 00-3 3v13z" />
              </svg>
              {post.comments_count ?? 0}
            </span>
            <span className="flex items-center gap-1" title="Views">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              {post.views_count}
            </span>
            {/* NEW */}
            <SaveButton post={post} />
          </div>
        </div>
      </div>
    </article>
  );
}