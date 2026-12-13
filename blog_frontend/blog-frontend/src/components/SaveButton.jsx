import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { selectIsAuthenticated } from "../features/auth/authSlice";
import { toggleSave } from "../features/bookmarks/bookmarksSlice";

// post: { slug, is_saved }
export default function SaveButton({ post }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  const handleClick = async (e) => {
    // The button may sit inside a card with links: do not navigate
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) {
      navigate("/login", { state: { from: location } });
      return;
    }
    if (isBusy) return;

    setIsBusy(true);
    setError("");
    const result = await dispatch(toggleSave({ slug: post.slug, isSaved: post.is_saved }));
    setIsBusy(false);

    if (toggleSave.rejected.match(result)) {
      setError("Could not update.");
      setTimeout(() => setError(""), 3000);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy}
        aria-pressed={post.is_saved}
        aria-label={post.is_saved ? "Remove from saved" : "Save post"}
        title={post.is_saved ? "Saved" : "Save"}
        className={`rounded-full p-1.5 transition disabled:opacity-60 ${
          post.is_saved ? "text-indigo-600" : "text-slate-500 hover:text-indigo-600"
        }`}
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill={post.is_saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
        </svg>
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}