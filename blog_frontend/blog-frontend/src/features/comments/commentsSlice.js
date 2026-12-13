import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../../api/axios";
import { parseError } from "../auth/authSlice";

const PAGE_SIZE = 10; // match backend CommentPagination.page_size

// Include HTTP status along with parseError
function parseWithStatus(error) {
  const parsed = parseError(error);
  const status = error.response?.status ?? null;
  if (status === 404) parsed.message = "This post or comment was not found.";
  return { ...parsed, status };
}

// ============================================================
// 1) THUNKS
// ============================================================

// Comments for a post. arg = { slug, page }
export const fetchComments = createAsyncThunk(
  "comments/fetchComments",
  async ({ slug, page = 1 }, { rejectWithValue }) => {
    try {
      const response = await api.get(`posts/${slug}/comments/`, { params: { page } });
      return { ...response.data, page, slug };
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

// New comment or reply. arg = { slug, body, parent }
export const addComment = createAsyncThunk(
  "comments/addComment",
  async ({ slug, body, parent = null }, { rejectWithValue }) => {
    try {
      const response = await api.post(`posts/${slug}/comments/`, { body, parent });
      return response.data;
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

// Edit. arg = { id, body }
export const editComment = createAsyncThunk(
  "comments/editComment",
  async ({ id, body }, { rejectWithValue }) => {
    try {
      const response = await api.patch(`comments/${id}/`, { body });
      return response.data;
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

// Delete. arg = id
export const removeComment = createAsyncThunk(
  "comments/removeComment",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`comments/${id}/`);
      return id;
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

// ============================================================
// 2) SLICE
// ============================================================
const initialState = {
  slug: null,
  items: [],
  count: 0,
  page: 1,
  totalPages: 1,
  total: 0,
  isLoading: false,
  error: null,
  requestId: null, // latest request (to ignore stale responses)
  isSaving: false,
  saveError: null,
  saveFieldErrors: {},
};

// Find a comment (or its reply) by id
function findComment(items, id) {
  for (const comment of items) {
    if (comment.id === id) return comment;
    const reply = comment.replies?.find((r) => r.id === id);
    if (reply) return reply;
  }
  return null;
}

const commentsSlice = createSlice({
  name: "comments",
  initialState,

  reducers: {
    clearCommentError(state) {
      state.saveError = null;
      state.saveFieldErrors = {};
    },
    // Clear old comments when leaving a post
    resetComments() {
      return initialState;
    },
  },

  extraReducers: (builder) => {
    builder
      // ---------- fetchComments ----------
      .addCase(fetchComments.pending, (state, action) => {
        // Clear old comments immediately when switching to another post
        if (state.slug !== action.meta.arg.slug) {
          state.items = [];
          state.count = 0;
          state.total = 0;
        }
        state.slug = action.meta.arg.slug;
        state.isLoading = true;
        state.error = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchComments.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        const { results, count, page, total_comments } = action.payload;
        state.items = results;
        state.count = count;
        state.page = page;
        state.totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
        state.total = total_comments;
        state.isLoading = false;
      })
      .addCase(fetchComments.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.isLoading = false;
        state.error = action.payload?.message || "Could not load comments.";
      })

      // ---------- addComment ----------
      .addCase(addComment.pending, (state) => {
        state.isSaving = true;
        state.saveError = null;
        state.saveFieldErrors = {};
      })
      .addCase(addComment.fulfilled, (state, action) => {
        state.isSaving = false;
        const comment = action.payload;
        if (comment.parent) {
          // Reply: add to parent's replies
          const parent = state.items.find((c) => c.id === comment.parent);
          if (parent) parent.replies.push(comment);
        } else {
          // New top-level comment: append at the end of the list (oldest-first ordering)
          state.items.push(comment);
          state.count += 1;
        }
        state.total += 1;
      })
      .addCase(addComment.rejected, (state, action) => {
        state.isSaving = false;
        state.saveError = action.payload?.message || "Could not post comment.";
        state.saveFieldErrors = action.payload?.fieldErrors || {};
      })

      // ---------- editComment ----------
      .addCase(editComment.pending, (state) => {
        state.isSaving = true;
        state.saveError = null;
        state.saveFieldErrors = {};
      })
      .addCase(editComment.fulfilled, (state, action) => {
        state.isSaving = false;
        const target = findComment(state.items, action.payload.id);
        if (target) {
          target.body = action.payload.body;
          target.updated_at = action.payload.updated_at;
          target.is_edited = action.payload.is_edited;
        }
      })
      .addCase(editComment.rejected, (state, action) => {
        state.isSaving = false;
        state.saveError = action.payload?.message || "Could not edit comment.";
        state.saveFieldErrors = action.payload?.fieldErrors || {};
      })

      // ---------- removeComment ----------
      .addCase(removeComment.pending, (state) => {
        state.isSaving = true;
        state.saveError = null;
      })
      .addCase(removeComment.fulfilled, (state, action) => {
        state.isSaving = false;
        const id = action.payload;
        const topIndex = state.items.findIndex((c) => c.id === id);
        if (topIndex !== -1) {
          // Top-level delete: its replies are also removed (backend CASCADE)
          state.total -= 1 + state.items[topIndex].replies.length;
          state.items.splice(topIndex, 1);
          state.count -= 1;
        } else {
          for (const comment of state.items) {
            const i = comment.replies.findIndex((r) => r.id === id);
            if (i !== -1) {
              comment.replies.splice(i, 1);
              state.total -= 1;
              break;
            }
          }
        }
      })
      .addCase(removeComment.rejected, (state, action) => {
        state.isSaving = false;
        state.saveError = action.payload?.message || "Could not delete comment.";
      });
  },
});

export const { clearCommentError, resetComments } = commentsSlice.actions;

// ============================================================
// 3) SELECTORS
// ============================================================
export const selectComments = (state) => state.comments;

export default commentsSlice.reducer;