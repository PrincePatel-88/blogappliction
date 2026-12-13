import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { selectIsAuthenticated } from "../features/auth/authSlice";
import { toggleLike } from "../features/posts/postsSlice";

export default function LikeButton({ post }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);

  const [isBusy, setIsBusy] = useState(false); // request in progress?
  const [error, setError] = useState("");

  const handleClick = async (e) => {
    // There may be a Link inside the card: prevent page navigation on click
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) {
      // Remember location so we return to this page after login
      navigate("/login", { state: { from: location } });
      return;
    }
    if (isBusy) return;

    setIsBusy(true);
    setError("");
    const result = await dispatch(toggleLike({ slug: post.slug, isLiked: post.is_liked }));
    setIsBusy(false);

    if (toggleLike.rejected.match(result)) {
      setError("Could not like.");
      setTimeout(() => setError(""), 3000);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy}
        aria-pressed={post.is_liked}
        aria-label={post.is_liked ? "Unlike" : "Like"}
        className={`flex items-center gap-1 rounded-full px-2 py-1 text-sm font-medium transition disabled:opacity-60 ${post.is_liked ? "text-red-600" : "text-gray-500 hover:text-red-500"
          }`}
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill={post.is_liked ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
          />
        </svg>
        {post.likes_count}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}