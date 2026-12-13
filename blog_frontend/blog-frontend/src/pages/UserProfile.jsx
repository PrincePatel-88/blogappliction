import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import FollowButton from "../components/FollowButton";
import FollowListModal from "../components/FollowListModel";
import PostCard from "../components/PostCard";
import {
  clearProfile,
  fetchProfile,
  fetchUserPosts,
  selectProfile,
  selectUserPosts,
} from "../features/follows/followsSlice";

const COLORS = ["bg-indigo-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-sky-600", "bg-violet-600"];

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function Stat({ label, value, onClick }) {
  const content = (
    <>
      <span className="block text-xl font-bold text-slate-900">{value}</span>
      <span className="block text-xs text-slate-500">{label}</span>
    </>
  );
  if (!onClick) return <div className="text-center">{content}</div>;
  return (
    <button onClick={onClick} className="rounded-lg px-3 py-1 text-center transition hover:bg-slate-100">
      {content}
    </button>
  );
}

export default function UserProfile() {
  const { id } = useParams();
  const dispatch = useDispatch();

  const { data: profile, isLoading, error, status } = useSelector(selectProfile);
  const posts = useSelector(selectUserPosts);

  const [modal, setModal] = useState(null); // null | "followers" | "following"

  // Load profile and first page of posts whenever the user id changes
  useEffect(() => {
    setModal(null);
    dispatch(fetchProfile(id));
    dispatch(fetchUserPosts({ id, page: 1 }));
    return () => {
      dispatch(clearProfile());
    };
  }, [dispatch, id]);

  const goToPage = (n) => {
    dispatch(fetchUserPosts({ id, page: n }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ---------- Loading ----------
  if (isLoading && !profile) {
    return (
      <div className="mx-auto max-w-5xl animate-pulse px-4 py-10">
        <div className="flex items-center gap-5">
          <div className="h-24 w-24 rounded-full bg-slate-200" />
          <div className="space-y-3">
            <div className="h-6 w-48 rounded bg-slate-200" />
            <div className="h-4 w-64 rounded bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  // ---------- Error / 404 ----------
  if (error || !profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-6xl">{status === 404 ? "🔍" : "⚠️"}</p>
        <h1 className="mt-5 text-2xl font-bold text-slate-900">
          {status === 404 ? "User not found" : "Profile could not be loaded"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
        <div className="mt-8 flex justify-center gap-3">
          {status !== 404 && (
            <button
              onClick={() => dispatch(fetchProfile(id))}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Try again
            </button>
          )}
          <Link
            to="/"
            className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50"
          >
            ← Home
          </Link>
        </div>
      </div>
    );
  }

  const avatarColor = COLORS[profile.id % COLORS.length];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      {/* ================= HEADER ================= */}
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5">
            <span
              className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-full text-3xl font-bold text-white sm:h-24 sm:w-24 ${avatarColor}`}
            >
              {profile.name?.[0]?.toUpperCase() || "?"}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold text-slate-900">{profile.name}</h1>
              <p className="text-sm text-slate-500">Joined {formatDate(profile.joined)}</p>
            </div>
          </div>

          <div className="sm:self-start">
            <FollowButton user={profile} />
          </div>
        </div>

        {profile.bio && (
          <p className="mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{profile.bio}</p>
        )}

        {/* Stats */}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <Stat label="Posts" value={profile.posts_count} />
          <Stat label="Followers" value={profile.followers_count} onClick={() => setModal("followers")} />
          <Stat label="Following" value={profile.following_count} onClick={() => setModal("following")} />
        </div>

        {profile.is_me && (
          <p className="mt-4 text-sm text-slate-500">
            This is how others see you. Your own posts (including drafts) are in{" "}
            <Link to="/my-posts" className="font-semibold text-indigo-600 hover:text-indigo-800">
              My Posts
            </Link>
            .
          </p>
        )}
      </section>

      {/* ================= POSTS ================= */}
      {!profile.is_me && (
        <section className="mt-10">
          <h2 className="text-xl font-bold text-slate-900">Posts by {profile.name}</h2>

          <div className="mt-6">
            {posts.error && posts.items.length === 0 && (
              <div role="alert" className="rounded-xl bg-red-50 p-6 text-center">
                <p className="text-sm text-red-700">{posts.error}</p>
                <button
                  onClick={() => goToPage(posts.page)}
                  className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Try again
                </button>
              </div>
            )}

            {posts.isLoading && posts.items.length === 0 && !posts.error && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="animate-pulse overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                    <div className="aspect-[16/10] bg-slate-200" />
                    <div className="space-y-3 p-5">
                      <div className="h-5 w-4/5 rounded bg-slate-200" />
                      <div className="h-4 w-full rounded bg-slate-200" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!posts.isLoading && !posts.error && posts.items.length === 0 && (
              <p className="rounded-xl bg-white p-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">
                {profile.name} has not published any posts yet.
              </p>
            )}

            {posts.items.length > 0 && (
              <div
                className={`grid grid-cols-1 gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${
                  posts.isLoading ? "opacity-50" : "opacity-100"
                }`}
              >
                {posts.items.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            )}

            {posts.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-4">
                <button
                  onClick={() => goToPage(posts.page - 1)}
                  disabled={posts.page <= 1 || posts.isLoading}
                  className="rounded-full px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  ← Previous
                </button>
                <span className="text-sm text-slate-500">
                  Page {posts.page} / {posts.totalPages}
                </span>
                <button
                  onClick={() => goToPage(posts.page + 1)}
                  disabled={posts.page >= posts.totalPages || posts.isLoading}
                  className="rounded-full px-4 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================= FOLLOWERS / FOLLOWING MODAL ================= */}
      {modal && <FollowListModal userId={profile.id} direction={modal} onClose={() => setModal(null)} />}
    </div>
  );
}