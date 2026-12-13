import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../../api/axios";
import { parseError } from "../auth/authSlice";
import { toggleSave } from "../bookmarks/bookmarksSlice";

const PAGE_SIZE = 9; // must match backend PostPagination.page_size

// ============================================================
// 1) HELPERS
// ============================================================

// Do not send empty filters ("", null) in the URL
function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== "" && value != null)
  );
}

// Convert post form data to FormData (multipart is needed for image upload)
function buildFormData(data) {
  const formData = new FormData();

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue; // not sent at all (important for PATCH)

    if (key === "tags") {
      value.forEach((id) => formData.append("tags", id));
    } else if (key === "cover_image") {
      formData.append(key, value instanceof File ? value : "");
    } else if (key === "category") {
      formData.append(key, value ?? "");
    } else {
      formData.append(key, value);
    }
  }
  return formData;
}

// New image file -> multipart, otherwise JSON (so tags: [] and cover_image: null work)
function toPayload(data) {
  return data.cover_image instanceof File ? buildFormData(data) : data;
}

function requestConfig(payload) {
  return payload instanceof FormData
    ? { headers: { "Content-Type": "multipart/form-data" } }
    : undefined;
}

// parseError plus the HTTP status (to show a clear 404 message)
function parseWithStatus(error) {
  const parsed = parseError(error);
  const status = error.response?.status ?? null;
  if (status === 404) parsed.message = "This post was not found or has been removed.";
  return { ...parsed, status };
}

// ============================================================
// 2) THUNKS
// ============================================================

// Home: everyone's published posts. params = { page, search, category, tag, ordering }
export const fetchPosts = createAsyncThunk("posts/fetchPosts", async (params, { rejectWithValue }) => {
  try {
    const page = params?.page || 1;
    const response = await api.get("posts/", { params: cleanParams(params) });
    return { ...response.data, page };
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

// My Posts: only my posts. params = { page, status, search }
export const fetchMyPosts = createAsyncThunk("posts/fetchMyPosts", async (params, { rejectWithValue }) => {
  try {
    const page = params?.page || 1;
    const response = await api.get("posts/my-posts/", { params: cleanParams(params) });
    return { ...response.data, page };
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

// One post (by slug)
export const fetchPost = createAsyncThunk("posts/fetchPost", async (slug, { rejectWithValue }) => {
  try {
    const response = await api.get(`posts/${slug}/`);
    return response.data;
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

export const createPost = createAsyncThunk("posts/createPost", async (data, { rejectWithValue }) => {
  try {
    const payload = toPayload(data);
    const response = await api.post("posts/", payload, requestConfig(payload));
    return response.data; // the new post (with slug)
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

export const updatePost = createAsyncThunk(
  "posts/updatePost",
  async ({ slug, data }, { rejectWithValue }) => {
    try {
      const payload = toPayload(data);
      const response = await api.patch(`posts/${slug}/`, payload, requestConfig(payload));
      return response.data;
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

export const deletePost = createAsyncThunk("posts/deletePost", async (slug, { rejectWithValue }) => {
  try {
    await api.delete(`posts/${slug}/`);
    return slug; // the reducer needs to know which post to remove
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

// Like / Unlike. isLiked = current state (true means we will unlike)
export const toggleLike = createAsyncThunk(
  "posts/toggleLike",
  async ({ slug, isLiked }, { rejectWithValue }) => {
    try {
      const response = isLiked
        ? await api.delete(`posts/${slug}/like/`)
        : await api.post(`posts/${slug}/like/`);
      return { slug, ...response.data }; // { slug, likes_count, is_liked }
    } catch (error) {
      return rejectWithValue({ ...parseWithStatus(error), slug });
    }
  }
);

export const fetchCategories = createAsyncThunk("posts/fetchCategories", async (_, { rejectWithValue }) => {
  try {
    const response = await api.get("categories/");
    return response.data;
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

export const fetchTags = createAsyncThunk("posts/fetchTags", async (_, { rejectWithValue }) => {
  try {
    const response = await api.get("tags/");
    return response.data;
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

// Update this post everywhere it is on screen (Home, My Posts, Detail)
function updateEverywhere(state, slug, updater) {
  for (const key of ["list", "myList"]) {
    const post = state[key].items.find((p) => p.slug === slug);
    if (post) updater(post);
  }
  if (state.current.post?.slug === slug) updater(state.current.post);
}

// ============================================================
// 3) SLICE
// ============================================================
const emptyList = () => ({
  items: [],
  count: 0,
  page: 1,
  totalPages: 1,
  isLoading: false,
  error: null,
  requestId: null, // latest request id (to ignore a slow old response)
});

const initialState = {
  list: emptyList(),
  myList: emptyList(),
  current: { post: null, isLoading: false, error: null, status: null, requestId: null },
  categories: [],
  tags: [],
  isSaving: false,
  saveError: null,
  saveFieldErrors: {},
};

// Same pending/fulfilled/rejected logic for Home and My Posts
function addListCases(builder, thunk, key) {
  builder
    .addCase(thunk.pending, (state, action) => {
      state[key].isLoading = true;
      state[key].error = null;
      state[key].requestId = action.meta.requestId;
    })
    .addCase(thunk.fulfilled, (state, action) => {
      if (state[key].requestId !== action.meta.requestId) return; // stale response
      const { results, count, page } = action.payload;
      state[key].items = results;
      state[key].count = count;
      state[key].page = page;
      state[key].totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
      state[key].isLoading = false;
    })
    .addCase(thunk.rejected, (state, action) => {
      if (state[key].requestId !== action.meta.requestId) return;
      state[key].isLoading = false;
      state[key].error = action.payload?.message || "Could not load posts.";
    });
}

const postsSlice = createSlice({
  name: "posts",
  initialState,

  reducers: {
    clearSaveError(state) {
      state.saveError = null;
      state.saveFieldErrors = {};
    },
    clearCurrentPost(state) {
      state.current = initialState.current;
    },
  },

  extraReducers: (builder) => {
    addListCases(builder, fetchPosts, "list");
    addListCases(builder, fetchMyPosts, "myList");

    builder
      // ---------- fetchPost (detail) ----------
      .addCase(fetchPost.pending, (state, action) => {
        state.current.isLoading = true;
        state.current.error = null;
        state.current.status = null;
        state.current.requestId = action.meta.requestId;
      })
      .addCase(fetchPost.fulfilled, (state, action) => {
        if (state.current.requestId !== action.meta.requestId) return;
        state.current.post = action.payload;
        state.current.isLoading = false;
      })
      .addCase(fetchPost.rejected, (state, action) => {
        if (state.current.requestId !== action.meta.requestId) return;
        state.current.post = null;
        state.current.isLoading = false;
        state.current.error = action.payload?.message || "Could not load post.";
        state.current.status = action.payload?.status ?? null;
      })

      // ---------- categories / tags ----------
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.categories = action.payload;
      })
      .addCase(fetchTags.fulfilled, (state, action) => {
        state.tags = action.payload;
      })

      // ---------- createPost ----------
      .addCase(createPost.pending, (state) => {
        state.isSaving = true;
        state.saveError = null;
        state.saveFieldErrors = {};
      })
      .addCase(createPost.fulfilled, (state, action) => {
        state.isSaving = false;
        state.current.post = action.payload;
      })
      .addCase(createPost.rejected, (state, action) => {
        state.isSaving = false;
        state.saveError = action.payload?.message || "Could not save post.";
        state.saveFieldErrors = action.payload?.fieldErrors || {};
      })

      // ---------- updatePost ----------
      .addCase(updatePost.pending, (state) => {
        state.isSaving = true;
        state.saveError = null;
        state.saveFieldErrors = {};
      })
      .addCase(updatePost.fulfilled, (state, action) => {
        state.isSaving = false;
        state.current.post = action.payload;
        const index = state.myList.items.findIndex((p) => p.slug === action.payload.slug);
        if (index !== -1) state.myList.items[index] = action.payload;
      })
      .addCase(updatePost.rejected, (state, action) => {
        state.isSaving = false;
        state.saveError = action.payload?.message || "Could not update post.";
        state.saveFieldErrors = action.payload?.fieldErrors || {};
      })

      // ---------- deletePost ----------
      .addCase(deletePost.pending, (state) => {
        state.isSaving = true;
        state.saveError = null;
      })
      .addCase(deletePost.fulfilled, (state, action) => {
        state.isSaving = false;
        const slug = action.payload;
        for (const key of ["list", "myList"]) {
          const before = state[key].items.length;
          state[key].items = state[key].items.filter((p) => p.slug !== slug);
          if (state[key].items.length < before) state[key].count -= 1;
        }
        state.current = initialState.current;
      })
      .addCase(deletePost.rejected, (state, action) => {
        state.isSaving = false;
        state.saveError = action.payload?.message || "Could not delete post.";
      })

      // ---------- toggleLike (optimistic) ----------
      .addCase(toggleLike.pending, (state, action) => {
        const { slug } = action.meta.arg;
        updateEverywhere(state, slug, (post) => {
          post.is_liked = !post.is_liked;
          post.likes_count += post.is_liked ? 1 : -1;
        });
      })
      .addCase(toggleLike.fulfilled, (state, action) => {
        const { slug, likes_count, is_liked } = action.payload;
        updateEverywhere(state, slug, (post) => {
          post.likes_count = likes_count; // server truth
          post.is_liked = is_liked;
        });
      })
      .addCase(toggleLike.rejected, (state, action) => {
        const { slug } = action.meta.arg;
        updateEverywhere(state, slug, (post) => {
          post.is_liked = !post.is_liked; // undo
          post.likes_count += post.is_liked ? 1 : -1;
        });
      })

      // ---------- toggleSave (optimistic, NEW) ----------
      .addCase(toggleSave.pending, (state, action) => {
        updateEverywhere(state, action.meta.arg.slug, (post) => {
          post.is_saved = !post.is_saved;
        });
      })
      .addCase(toggleSave.fulfilled, (state, action) => {
        updateEverywhere(state, action.payload.slug, (post) => {
          post.is_saved = action.payload.is_saved; // server truth
        });
      })
      .addCase(toggleSave.rejected, (state, action) => {
        updateEverywhere(state, action.meta.arg.slug, (post) => {
          post.is_saved = !post.is_saved; // undo
        });
      });
  },
});

export const { clearSaveError, clearCurrentPost } = postsSlice.actions;

// ============================================================
// 4) SELECTORS
// ============================================================
export const selectList = (state) => state.posts.list;
export const selectMyList = (state) => state.posts.myList;
export const selectCurrent = (state) => state.posts.current;
export const selectCategories = (state) => state.posts.categories;
export const selectTags = (state) => state.posts.tags;
export const selectIsSaving = (state) => state.posts.isSaving;
export const selectSaveError = (state) => state.posts.saveError;
export const selectSaveFieldErrors = (state) => state.posts.saveFieldErrors;

export default postsSlice.reducer;