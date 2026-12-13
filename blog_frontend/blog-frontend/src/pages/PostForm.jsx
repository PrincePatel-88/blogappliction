import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  clearSaveError,
  createPost,
  fetchCategories,
  fetchPost,
  fetchTags,
  selectCategories,
  selectCurrent,
  selectIsSaving,
  selectSaveError,
  selectSaveFieldErrors,
  selectTags,
  updatePost,
} from "../features/posts/postsSlice";

const MAX_TAGS = 5;
const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // same 2 MB limit as the backend
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Initial form values from post ("" instead of null so inputs stay controlled)
const toForm = (post) => ({
  title: post?.title || "",
  excerpt: post?.excerpt || "",
  content: post?.content || "",
  category: post?.category?.id ? String(post.category.id) : "",
  tags: post?.tags?.map((t) => t.id) || [],
  status: post?.status || "draft",
});

const inputClass = (hasError) =>
  `mt-1.5 w-full rounded-xl border bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:bg-white focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-100 ${hasError
    ? "border-red-400 focus:border-red-500 focus:ring-red-100"
    : "border-slate-200 hover:border-slate-300 focus:border-[#9a6672] focus:ring-[#9a6672]/15"
  }`;

// Converts a relative image path (/media/...) into a full URL
function imageUrl(path) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/api\/?$/, "");
  return `${base}${path}`;
}

// ============================================================
// FORM BODY: actual form (Create if initialPost is null, otherwise Edit)
// ============================================================
function PostFormBody({ initialPost }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const isEdit = Boolean(initialPost);

  const categories = useSelector(selectCategories);
  const tags = useSelector(selectTags);
  const isSaving = useSelector(selectIsSaving);
  const saveError = useSelector(selectSaveError);
  const fieldErrors = useSelector(selectSaveFieldErrors);

  const [form, setForm] = useState(() => toForm(initialPost));
  const [newFile, setNewFile] = useState(null); // newly selected image
  const [removeImage, setRemoveImage] = useState(false); // should the old image be removed?
  const [preview, setPreview] = useState(null); // preview URL for the new file
  const [imageError, setImageError] = useState("");
  const [tagError, setTagError] = useState("");

  // Clear old save errors when opening and leaving the form
  useEffect(() => {
    dispatch(clearSaveError());
    return () => dispatch(clearSaveError());
  }, [dispatch]);

  // Create preview for the new file, and revoke old URL from memory (prevent leaks)
  useEffect(() => {
    if (!newFile) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(newFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [newFile]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const toggleTag = (id) => {
    setTagError("");
    setForm((prev) => {
      if (prev.tags.includes(id)) return { ...prev, tags: prev.tags.filter((t) => t !== id) };
      if (prev.tags.length >= MAX_TAGS) {
        setTagError(`You can select at most ${MAX_TAGS} tags.`);
        return prev;
      }
      return { ...prev, tags: [...prev.tags, id] };
    });
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // trigger onChange even if the same file is chosen again
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setImageError("Only JPG, PNG or WEBP images are allowed.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setImageError("Image must be smaller than 2 MB.");
      return;
    }
    setImageError("");
    setNewFile(file);
    setRemoveImage(false);
  };

  const handleRemoveImage = () => {
    setNewFile(null);
    setImageError("");
    setRemoveImage(true); // in edit mode: old image will also be removed from the server
  };

  // In edit mode: has anything changed? (Always allowed in create mode)
  const initial = toForm(initialPost);
  const hasChanges =
    !isEdit ||
    newFile !== null ||
    removeImage ||
    JSON.stringify(form) !== JSON.stringify(initial);

  const existingCover = !removeImage ? imageUrl(initialPost?.cover_image) : null;
  const shownImage = preview || existingCover;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving || !hasChanges) return;

    const data = {
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      content: form.content.trim(),
      category: form.category ? Number(form.category) : null,
      tags: form.tags,
      status: form.status,
    };
    // cover_image: file = upload, null = remove, undefined (not sent) = keep as is
    if (newFile) data.cover_image = newFile;
    else if (removeImage && initialPost?.cover_image) data.cover_image = null;

    const result = isEdit
      ? await dispatch(updatePost({ slug: initialPost.slug, data }))
      : await dispatch(createPost(data));

    const succeeded = isEdit ? updatePost.fulfilled.match(result) : createPost.fulfilled.match(result);
    if (succeeded) {
      navigate(`/posts/${result.payload.slug}`, { replace: true });
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <Link
        to={isEdit ? `/posts/${initialPost.slug}` : "/my-posts"}
        className="inline-flex items-center gap-1 rounded text-[13px] font-medium text-slate-500 transition hover:text-[#9a6672] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
      >
        ← Back
      </Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        {isEdit ? "Edit post" : "Write a new post"}
      </h1>

      {saveError && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {saveError}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="mt-5 space-y-5 rounded-2xl bg-white p-5 shadow-sm shadow-slate-200/60 ring-1 ring-slate-200 sm:p-7"
        noValidate
      >
        {/* Title */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-slate-800">
            Title
          </label>
          <input
            id="title"
            name="title"
            type="text"
            maxLength={200}
            value={form.title}
            onChange={handleChange}
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.title)}
            className={inputClass(fieldErrors.title)}
            placeholder="Post title"
          />
          {fieldErrors.title && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.title}</p>}
        </div>

        {/* Category */}
        <div>
          <label htmlFor="category" className="block text-sm font-medium text-slate-800">
            Category
          </label>
          <select
            id="category"
            name="category"
            value={form.category}
            onChange={handleChange}
            disabled={isSaving}
            className={`${inputClass(fieldErrors.category)} cursor-pointer`}
          >
            <option value="">No category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {fieldErrors.category && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.category}</p>}
        </div>

        {/* Tags */}
        <div>
          <p className="block text-sm font-medium text-slate-800">
            Tags{" "}
            <span className="font-normal text-slate-400">
              ({form.tags.length}/{MAX_TAGS})
            </span>
          </p>
          {tags.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-400">No tags yet (create them from the admin panel).</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const selected = form.tags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    disabled={isSaving}
                    aria-pressed={selected}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20 disabled:cursor-not-allowed disabled:opacity-60 ${selected
                        ? "bg-[#9a6672] text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                      }`}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
          )}
          {(tagError || fieldErrors.tags) && (
            <p className="mt-1.5 text-xs text-red-600">{tagError || fieldErrors.tags}</p>
          )}
        </div>

        {/* Cover image */}
        <div>
          <p className="block text-sm font-medium text-slate-800">Cover image (optional)</p>
          {shownImage && (
            <img
              src={shownImage}
              alt="Cover preview"
              className="mt-2 aspect-video w-full rounded-xl object-cover ring-1 ring-slate-200"
            />
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 shadow-sm transition hover:border-[#9a6672]/40 hover:bg-[#9a6672]/5 hover:text-[#8a5466] focus-within:ring-4 focus-within:ring-[#9a6672]/20">
              {shownImage ? "Change image" : "Choose image"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFile}
                disabled={isSaving}
                className="hidden"
              />
            </label>
            {shownImage && (
              <button
                type="button"
                onClick={handleRemoveImage}
                disabled={isSaving}
                className="rounded text-[13px] font-medium text-red-600 transition hover:text-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:opacity-60"
              >
                Remove image
              </button>
            )}
            <span className="text-xs text-slate-400">JPG, PNG, WEBP · max 2 MB</span>
          </div>
          {(imageError || fieldErrors.cover_image) && (
            <p className="mt-1.5 text-xs text-red-600">{imageError || fieldErrors.cover_image}</p>
          )}
        </div>

        {/* Excerpt */}
        <div>
          <label htmlFor="excerpt" className="block text-sm font-medium text-slate-800">
            Short summary (optional)
          </label>
          <textarea
            id="excerpt"
            name="excerpt"
            rows={2}
            maxLength={300}
            value={form.excerpt}
            onChange={handleChange}
            disabled={isSaving}
            className={`${inputClass(fieldErrors.excerpt)} resize-y`}
            placeholder="If left blank, it will be generated automatically from the start of the content"
          />
          <div className="mt-1.5 flex justify-between">
            <span className="text-xs text-red-600">{fieldErrors.excerpt}</span>
            <span className="text-xs text-slate-400">{form.excerpt.length}/300</span>
          </div>
        </div>

        {/* Content */}
        <div>
          <label htmlFor="content" className="block text-sm font-medium text-slate-800">
            Content
          </label>
          <textarea
            id="content"
            name="content"
            rows={14}
            value={form.content}
            onChange={handleChange}
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.content)}
            className={`${inputClass(fieldErrors.content)} resize-y leading-6`}
            placeholder="Write your blog here..."
          />
          {fieldErrors.content && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.content}</p>}
        </div>

        {/* Status */}
        <div>
          <label htmlFor="status" className="block text-sm font-medium text-slate-800">
            Status
          </label>
          <select
            id="status"
            name="status"
            value={form.status}
            onChange={handleChange}
            disabled={isSaving}
            className={`${inputClass(fieldErrors.status)} cursor-pointer`}
          >
            <option value="draft">Draft (visible only to me)</option>
            <option value="published">Publish (visible to everyone)</option>
          </select>
          {fieldErrors.status && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.status}</p>}
        </div>

        {/* Buttons */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
          <Link
            to={isEdit ? `/posts/${initialPost.slug}` : "/my-posts"}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-center text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/20"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSaving || !hasChanges}
            className="flex items-center justify-center rounded-lg bg-[#9a6672] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#9a6672]/25 transition hover:bg-[#85535f] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9a6672]/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
          >
            {isSaving ? (
              <>
                <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Saving...
              </>
            ) : isEdit ? (
              "Save changes"
            ) : form.status === "published" ? (
              "Publish"
            ) : (
              "Save draft"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

// ============================================================
// WRAPPER: fetches data, then shows the form
// ============================================================
export default function PostForm() {
  const { slug } = useParams(); // undefined on /posts/new, slug on edit
  const dispatch = useDispatch();
  const isEdit = Boolean(slug);
  const { post, error } = useSelector(selectCurrent);

  useEffect(() => {
    dispatch(fetchCategories());
    dispatch(fetchTags());
    if (isEdit) dispatch(fetchPost(slug));
  }, [dispatch, isEdit, slug]);

  if (!isEdit) return <PostFormBody key="new" initialPost={null} />;

  // Edit: do not show the form until the post for the matching slug arrives
  const ready = post && post.slug === slug;

  if (!ready) {
    if (error) {
      return (
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Could not load post</h1>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
          <Link
            to="/my-posts"
            className="mt-6 inline-block rounded text-sm font-medium text-[#9a6672] transition hover:text-[#85535f] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
          >
            ← My posts
          </Link>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-2xl animate-pulse space-y-4 px-4 py-8">
        <div className="h-7 w-1/2 rounded-lg bg-slate-200" />
        <div className="h-64 rounded-2xl bg-slate-200" />
      </div>
    );
  }

  // Trying to edit someone else's post: backend blocks this too, this is for UX
  if (!post.is_owner) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">You cannot edit this post</h1>
        <Link
          to="/"
          className="mt-6 inline-block rounded text-sm font-medium text-[#9a6672] transition hover:text-[#85535f] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6672]/40"
        >
          ← Home
        </Link>
      </div>
    );
  }

  return <PostFormBody key={post.slug} initialPost={post} />;
}