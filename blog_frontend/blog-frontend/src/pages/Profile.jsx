import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import FollowListModal from "../components/FollowListModel";
import {
  clearProfileError,
  selectIsUpdating,
  selectUpdateError,
  selectUpdateFieldErrors,
  selectUser,
  updateProfile,
} from "../features/auth/authSlice";
import { clearProfile, fetchProfile, selectProfile } from "../features/follows/followsSlice"; // NEW

// Builds initial form values from the user object ("" instead of null so inputs stay controlled)
const toForm = (user) => ({
  first_name: user?.first_name || "",
  last_name: user?.last_name || "",
  phone: user?.profile?.phone || "",
  bio: user?.profile?.bio || "",
});

// Input class in one place: red border if there is an error
const inputClass = (hasError) =>
  `mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 disabled:bg-gray-100 ${hasError
    ? "border-red-400 focus:ring-red-200"
    : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-200"
  }`;

const BIO_MAX = 500; // matches the backend limit

export default function Profile() {
  const dispatch = useDispatch();

  const user = useSelector(selectUser);
  const isUpdating = useSelector(selectIsUpdating);
  const updateError = useSelector(selectUpdateError);
  const fieldErrors = useSelector(selectUpdateFieldErrors);

  // NEW: my own counts (posts, followers, following)
  const { data: stats } = useSelector(selectProfile);
  const [modal, setModal] = useState(null); // null | "followers" | "following"

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(() => toForm(user));
  const [successMsg, setSuccessMsg] = useState("");

  // Clear old errors when opening and leaving the page
  useEffect(() => {
    dispatch(clearProfileError());
    return () => dispatch(clearProfileError());
  }, [dispatch]);

  // NEW: load my counts from the public profile endpoint
  useEffect(() => {
    if (user?.id) dispatch(fetchProfile(user.id));
    return () => {
      dispatch(clearProfile());
    };
  }, [dispatch, user?.id]);

  // Auto-dismiss success message after 3 seconds
  useEffect(() => {
    if (!successMsg) return;
    const timer = setTimeout(() => setSuccessMsg(""), 3000);
    return () => clearTimeout(timer); // stop timer when leaving the page
  }, [successMsg]);

  // Safety: user is always present inside ProtectedRoute
  if (!user) return null;

  // Are form values different from the user's actual values? (Save allowed only then)
  const original = toForm(user);
  const hasChanges = Object.keys(original).some((key) => form[key].trim() !== original[key]);

  const startEditing = () => {
    setForm(toForm(user)); // always start with fresh data
    dispatch(clearProfileError());
    setSuccessMsg("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setForm(toForm(user)); // revert changes
    dispatch(clearProfileError());
    setIsEditing(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isUpdating || !hasChanges) return;

    const result = await dispatch(
      updateProfile({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        bio: form.bio.trim(),
      })
    );

    // Return to View mode only on success. On failure, keep form open and show errors
    if (updateProfile.fulfilled.match(result)) {
      setIsEditing(false);
      setSuccessMsg("Profile saved.");
    }
  };

  const initial = (user.first_name?.[0] || user.email[0]).toUpperCase();
  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top bar */}
      <header className="bg-white shadow-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <h1 className="text-lg font-bold text-gray-900">My Profile</h1>
          <Link to="/" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">
            ← Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {/* Success message */}
        {successMsg && (
          <div role="status" className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
            {successMsg}
          </div>
        )}

        <div className="rounded-2xl bg-white p-6 shadow sm:p-8">
          {/* Avatar + name */}
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-2xl font-bold text-white">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-gray-900">{fullName || "Name not set"}</p>
              <p className="truncate text-sm text-gray-500">{user.email}</p>
            </div>
          </div>

          {/* NEW: Posts / Followers / Following */}
          {stats && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <div className="px-3 py-1 text-center">
                <span className="block text-xl font-bold text-gray-900">{stats.posts_count}</span>
                <span className="block text-xs text-gray-500">Posts</span>
              </div>
              <button
                type="button"
                onClick={() => setModal("followers")}
                className="rounded-lg px-3 py-1 text-center transition hover:bg-gray-100"
              >
                <span className="block text-xl font-bold text-gray-900">{stats.followers_count}</span>
                <span className="block text-xs text-gray-500">Followers</span>
              </button>
              <button
                type="button"
                onClick={() => setModal("following")}
                className="rounded-lg px-3 py-1 text-center transition hover:bg-gray-100"
              >
                <span className="block text-xl font-bold text-gray-900">{stats.following_count}</span>
                <span className="block text-xs text-gray-500">Following</span>
              </button>
            </div>
          )}

          <hr className="my-6 border-gray-200" />

          {/* ================= VIEW MODE ================= */}
          {!isEditing && (
            <>
              <dl className="space-y-4 text-sm">
                <div>
                  <dt className="text-gray-500">First name</dt>
                  <dd className="font-medium text-gray-900">{user.first_name || "-"}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Last name</dt>
                  <dd className="font-medium text-gray-900">{user.last_name || "-"}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Phone</dt>
                  <dd className="font-medium text-gray-900">{user.profile?.phone || "-"}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Bio</dt>
                  <dd className="whitespace-pre-wrap break-words font-medium text-gray-900">
                    {user.profile?.bio || "-"}
                  </dd>
                </div>
              </dl>

              <button
                onClick={startEditing}
                className="mt-6 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Edit profile
              </button>
            </>
          )}

          {/* ================= EDIT MODE ================= */}
          {isEditing && (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {updateError && (
                <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                  {updateError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="first_name" className="block text-sm font-medium text-gray-700">
                    First name
                  </label>
                  <input
                    id="first_name"
                    name="first_name"
                    type="text"
                    maxLength={50}
                    autoComplete="given-name"
                    value={form.first_name}
                    onChange={handleChange}
                    disabled={isUpdating}
                    aria-invalid={Boolean(fieldErrors.first_name)}
                    className={inputClass(fieldErrors.first_name)}
                  />
                  {fieldErrors.first_name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.first_name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="last_name" className="block text-sm font-medium text-gray-700">
                    Last name
                  </label>
                  <input
                    id="last_name"
                    name="last_name"
                    type="text"
                    maxLength={50}
                    autoComplete="family-name"
                    value={form.last_name}
                    onChange={handleChange}
                    disabled={isUpdating}
                    aria-invalid={Boolean(fieldErrors.last_name)}
                    className={inputClass(fieldErrors.last_name)}
                  />
                  {fieldErrors.last_name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.last_name}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={user.email}
                  disabled
                  readOnly
                  className="mt-1 w-full cursor-not-allowed rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-500"
                />
                <p className="mt-1 text-xs text-gray-400">Email cannot be changed.</p>
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-700">
                  Phone
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  maxLength={20}
                  autoComplete="tel"
                  value={form.phone}
                  onChange={handleChange}
                  disabled={isUpdating}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  className={inputClass(fieldErrors.phone)}
                  placeholder="+91 98765 43210"
                />
                {fieldErrors.phone && <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>}
              </div>

              <div>
                <label htmlFor="bio" className="block text-sm font-medium text-gray-700">
                  Bio
                </label>
                <textarea
                  id="bio"
                  name="bio"
                  rows={4}
                  maxLength={BIO_MAX}
                  value={form.bio}
                  onChange={handleChange}
                  disabled={isUpdating}
                  aria-invalid={Boolean(fieldErrors.bio)}
                  className={inputClass(fieldErrors.bio)}
                  placeholder="Write something about yourself..."
                />
                <div className="mt-1 flex justify-between">
                  <span className="text-xs text-red-600">{fieldErrors.bio}</span>
                  <span className="text-xs text-gray-400">
                    {form.bio.length}/{BIO_MAX}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={isUpdating || !hasChanges}
                  className="flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUpdating ? (
                    <>
                      <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Saving...
                    </>
                  ) : (
                    "Save"
                  )}
                </button>
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={isUpdating}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      {/* NEW: Followers / Following popup */}
      {modal && <FollowListModal userId={user.id} direction={modal} onClose={() => setModal(null)} />}
    </div>
  );
}