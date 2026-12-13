import { Link } from "react-router-dom";
import FollowButton from "./FollowButton";

const COLORS = ["bg-indigo-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-sky-600", "bg-violet-600"];

// user: { id, name, bio, followers_count, is_following, is_me }
export default function UserCard({ user, onNavigate }) {
  const avatarColor = COLORS[user.id % COLORS.length];

  return (
    <div className="flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200 transition hover:ring-slate-300">
      <Link to={`/users/${user.id}`} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white ${avatarColor}`}
        >
          {user.name?.[0]?.toUpperCase() || "?"}
        </span>

        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900">
            {user.name}
            {user.is_me && <span className="ml-2 text-xs font-medium text-slate-400">(you)</span>}
          </span>
          {user.bio && <span className="block truncate text-xs text-slate-500">{user.bio}</span>}
          <span className="block text-xs text-slate-400">
            {user.followers_count} {user.followers_count === 1 ? "follower" : "followers"}
          </span>
        </span>
      </Link>

      <FollowButton user={user} size="sm" />
    </div>
  );
}