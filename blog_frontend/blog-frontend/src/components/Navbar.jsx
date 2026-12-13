import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, NavLink } from "react-router-dom";
import {
  logoutUser,
  selectIsAuthenticated,
  selectIsInitializing,
  selectUser,
} from "../features/auth/authSlice";

// Highlight the link of the current page (desktop)
const linkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40 ${isActive
    ? "bg-[#9a6672]/10 text-[#9a6672]"
    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  }`;

// Highlight the link of the current page (mobile menu)
const mobileLinkClass = ({ isActive }) =>
  `block rounded-lg px-3 text-[15px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40 ${isActive
    ? "bg-[#9a6672]/10 text-[#9a6672]"
    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
  }`;

export default function Navbar() {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isInitializing = useSelector(selectIsInitializing);

  const [menuOpen, setMenuOpen] = useState(false); // mobile menu
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = async () => {
    if (isLoggingOut) return; // prevent double click
    setIsLoggingOut(true);
    closeMenu();
    await dispatch(logoutUser());
    // Navbar stays mounted on every page, so loading must be reset manually
    setIsLoggingOut(false);
  };

  const displayName = user?.first_name || user?.email || "";
  const initial = displayName ? displayName[0].toUpperCase() : "?";

  return (
    <nav className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#b07a86] to-[#8a5466] font-serif text-lg font-bold text-white shadow-sm">
            BS
          </span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">BlogSpace</span>
        </Link>

        {/* ================= DESKTOP LINKS ================= */}
        {!isInitializing && (
          <div className="hidden items-center gap-1 lg:flex">
            <NavLink to="/" end className={linkClass}>
              Home
            </NavLink>

            {isAuthenticated ? (
              <>
                {/* Find people: only after login */}
                <NavLink to="/users" className={linkClass}>
                  Find people
                </NavLink>

                <NavLink to="/ask" className={linkClass}>
                  Ask AI
                </NavLink>

                <NavLink to="/ai-writer" className={linkClass}>
                  AI Writer
                </NavLink>

                <NavLink to="/recommend" className={linkClass}>
                  Recommend
                </NavLink>

                <NavLink to="/my-posts" className={linkClass}>
                  My Posts
                </NavLink>

                {/* NEW */}
                <NavLink to="/saved" className={linkClass}>
                  Saved
                </NavLink>

                <NavLink to="/posts/new" className={linkClass}>
                  Write
                </NavLink>

                <span className="mx-2 h-6 w-px bg-slate-200" aria-hidden="true" />

                <NavLink to="/profile" className={linkClass}>
                  <span className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#b07a86] to-[#8a5466] text-xs font-bold text-white shadow-sm">
                      {initial}
                    </span>
                    Profile
                  </span>
                </NavLink>
                <button
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="ml-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoggingOut ? "Logging out..." : "Logout"}
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={linkClass}>
                  Login
                </NavLink>
                <Link
                  to="/signup"
                  className="ml-2 rounded-lg bg-[#9a6672] px-4 py-2 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40 active:scale-[0.98]"
                >
                  Signup
                </Link>
              </>
            )}
          </div>
        )}

        {/* ================= MOBILE HAMBURGER BUTTON ================= */}
        {!isInitializing && (
          <button
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40 lg:hidden"
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        )}
      </div>

      {/* ================= MOBILE MENU ================= */}
      {!isInitializing && menuOpen && (
        <div className="max-h-[calc(100vh-4rem)] space-y-1 overflow-y-auto border-t border-slate-100 bg-white px-4 py-3 shadow-lg lg:hidden">
          <NavLink to="/" end onClick={closeMenu} className={mobileLinkClass}>
            <span className="block py-2">Home</span>
          </NavLink>

          {isAuthenticated ? (
            <>
              {/* Find people: only after login */}
              <NavLink to="/users" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Find people</span>
              </NavLink>

              <NavLink to="/ask" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Ask AI</span>
              </NavLink>

              <NavLink to="/recommend" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Recommend</span>
              </NavLink>

              <NavLink to="/ai-writer" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">AI Writer</span>
              </NavLink>

              <NavLink to="/my-posts" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">My Posts</span>
              </NavLink>

              {/* NEW */}
              <NavLink to="/saved" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Saved</span>
              </NavLink>

              <NavLink to="/posts/new" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Write</span>
              </NavLink>

              <NavLink to="/profile" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Profile ({displayName})</span>
              </NavLink>

              <button
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoggingOut ? "Logging out..." : "Logout"}
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" onClick={closeMenu} className={mobileLinkClass}>
                <span className="block py-2">Login</span>
              </NavLink>
              <Link
                to="/signup"
                onClick={closeMenu}
                className="mt-3 block rounded-xl bg-[#9a6672] px-4 py-3 text-center text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
              >
                Signup
              </Link>
            </>
          )}
        </div>
      )}
    </nav>
  );
}