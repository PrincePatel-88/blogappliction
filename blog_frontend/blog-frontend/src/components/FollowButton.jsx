import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { selectIsAuthenticated } from "../features/auth/authSlice";
import { toggleFollow } from "../features/follows/followsSlice";

// user: { id, is_following, is_me }
export default function FollowButton({ user, size = "md" }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  // Never show a follow button on your own profile or card
  if (user.is_me) return null;

  const handleClick = async (e) => {
    // The button can sit inside a card with a link: do not navigate
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) {
      // Remember this page so login can bring the user back
      navigate("/login", { state: { from: location } });
      return;
    }
    if (isBusy) return;

    setIsBusy(true);
    setError("");
    const result = await dispatch(toggleFollow({ id: user.id, isFollowing: user.is_following }));
    setIsBusy(false);

    if (toggleFollow.rejected.match(result)) {
      setError("Could not update. Try again.");
      setTimeout(() => setError(""), 3000);
    }
  };

  const sizeClass = size === "sm" ? "px-3 py-1 text-xs" : "px-5 py-2 text-sm";
  const stateClass = user.is_following
    ? "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-red-50 hover:text-red-600 hover:ring-red-200"
    : "bg-indigo-600 text-white hover:bg-indigo-700";

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy}
        aria-pressed={user.is_following}
        className={`rounded-full font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass} ${stateClass}`}
      >
        {user.is_following ? "Following" : "Follow"}
      </button>
      {error && <span className="mt-1 text-xs text-red-600">{error}</span>}
    </span>
  );
}