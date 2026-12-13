import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../../api/axios";
import { parseError } from "../auth/authSlice";
import { toggleSave } from "../bookmarks/bookmarksSlice"; // NEW

const USERS_PAGE = 20; // backend UserPagination.page_size
const POSTS_PAGE = 9;  // backend PostsPagination.page_size

// parseError plus the HTTP status (to show a clear 404 message)
function parseWithStatus(error) {
  const parsed = parseError(error);
  const status = error.response?.status ?? null;
  if (status === 404) parsed.message = "This user was not found.";
  return { ...parsed, status };
}

// ============================================================
// 1) THUNKS
// ============================================================
export const fetchProfile = createAsyncThunk("follows/fetchProfile", async (id, { rejectWithValue }) => {
  try {
    const response = await api.get(`users/${id}/`);
    return response.data;
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

// arg = { id, page }
export const fetchUserPosts = createAsyncThunk(
  "follows/fetchUserPosts",
  async ({ id, page = 1 }, { rejectWithValue }) => {
    try {
      const response = await api.get(`users/${id}/posts/`, { params: { page } });
      return { ...response.data, page, id };
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

// arg = { id, direction: "followers" | "following", page }
export const fetchFollowList = createAsyncThunk(
  "follows/fetchFollowList",
  async ({ id, direction, page = 1 }, { rejectWithValue }) => {
    try {
      const response = await api.get(`users/${id}/${direction}/`, { params: { page } });
      return { ...response.data, page };
    } catch (error) {
      return rejectWithValue(parseWithStatus(error));
    }
  }
);

// arg = query string (at least 2 characters)
export const searchUsers = createAsyncThunk("follows/searchUsers", async (query, { rejectWithValue }) => {
  try {
    const response = await api.get("users/search/", { params: { q: query } });
    return response.data;
  } catch (error) {
    return rejectWithValue(parseWithStatus(error));
  }
});

// arg = { id, isFollowing } (isFollowing = current state, true means we will unfollow)
export const toggleFollow = createAsyncThunk(
  "follows/toggleFollow",
  async ({ id, isFollowing }, { rejectWithValue }) => {
    try {
      const response = isFollowing ? await api.delete(`users/${id}/follow/`) : await api.post(`users/${id}/follow/`);
      return { id, ...response.data }; // { id, followers_count, is_following }
    } catch (error) {
      return rejectWithValue({ ...parseWithStatus(error), id });
    }
  }
);

// ============================================================
// 2) SLICE
// ============================================================
const emptyPaged = () => ({
  items: [],
  count: 0,
  page: 1,
  totalPages: 1,
  isLoading: false,
  error: null,
  requestId: null, // latest request, so a slow old response cannot overwrite a newer one
});

const initialState = {
  profile: { data: null, isLoading: false, error: null, status: null, requestId: null },
  posts: emptyPaged(),
  list: { ...emptyPaged(), direction: null, userId: null },
  search: { ...emptyPaged(), query: "" },
};

// Find this user everywhere on screen and apply a change
function updateUserEverywhere(state, id, updater) {
  if (state.profile.data?.id === id) updater(state.profile.data);
  for (const key of ["list", "search"]) {
    const user = state[key].items.find((u) => u.id === id);
    if (user) updater(user);
  }
}

// Shared pending / fulfilled / rejected for paged lists
function addPagedCases(builder, thunk, key, pageSize, fallbackError, onPending) {
  builder
    .addCase(thunk.pending, (state, action) => {
      onPending?.(state[key], action);
      state[key].isLoading = true;
      state[key].error = null;
      state[key].requestId = action.meta.requestId;
    })
    .addCase(thunk.fulfilled, (state, action) => {
      if (state[key].requestId !== action.meta.requestId) return; // stale response
      const { results, count, page } = action.payload;
      state[key].items = results;
      state[key].count = count;
      state[key].page = page || 1;
      state[key].totalPages = Math.max(1, Math.ceil(count / pageSize));
      state[key].isLoading = false;
    })
    .addCase(thunk.rejected, (state, action) => {
      if (state[key].requestId !== action.meta.requestId) return;
      state[key].isLoading = false;
      state[key].error = action.payload?.message || fallbackError;
    });
}

const followsSlice = createSlice({
  name: "follows",
  initialState,

  reducers: {
    clearProfile(state) {
      state.profile = initialState.profile;
      state.posts = emptyPaged();
    },
    clearList(state) {
      state.list = initialState.list;
    },
    clearSearch(state) {
      state.search = initialState.search;
    },
  },

  extraReducers: (builder) => {
    // Posts: if another user's page is opened, drop the old posts at once
    addPagedCases(builder, fetchUserPosts, "posts", POSTS_PAGE, "Posts could not be loaded.", (slice, action) => {
      if (slice.userId !== action.meta.arg.id) {
        slice.items = [];
        slice.count = 0;
      }
      slice.userId = action.meta.arg.id;
    });

    // Followers / following: a different list (or user) starts empty
    addPagedCases(builder, fetchFollowList, "list", USERS_PAGE, "The list could not be loaded.", (slice, action) => {
      const { id, direction } = action.meta.arg;
      if (slice.userId !== id || slice.direction !== direction) {
        slice.items = [];
        slice.count = 0;
      }
      slice.userId = id;
      slice.direction = direction;
    });

    builder
      // ---------- profile ----------
      .addCase(fetchProfile.pending, (state, action) => {
        // Another user: clear the old profile so it does not flash
        if (state.profile.data && String(state.profile.data.id) !== String(action.meta.arg)) {
          state.profile.data = null;
        }
        state.profile.isLoading = true;
        state.profile.error = null;
        state.profile.status = null;
        state.profile.requestId = action.meta.requestId;
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        if (state.profile.requestId !== action.meta.requestId) return;
        state.profile.data = action.payload;
        state.profile.isLoading = false;
      })
      .addCase(fetchProfile.rejected, (state, action) => {
        if (state.profile.requestId !== action.meta.requestId) return;
        state.profile.data = null;
        state.profile.isLoading = false;
        state.profile.error = action.payload?.message || "Profile could not be loaded.";
        state.profile.status = action.payload?.status ?? null;
      })

      // ---------- search ----------
      .addCase(searchUsers.pending, (state, action) => {
        state.search.isLoading = true;
        state.search.error = null;
        state.search.query = action.meta.arg;
        state.search.requestId = action.meta.requestId;
      })
      .addCase(searchUsers.fulfilled, (state, action) => {
        if (state.search.requestId !== action.meta.requestId) return;
        state.search.items = action.payload.results;
        state.search.count = action.payload.count;
        state.search.isLoading = false;
      })
      .addCase(searchUsers.rejected, (state, action) => {
        if (state.search.requestId !== action.meta.requestId) return;
        state.search.isLoading = false;
        state.search.error = action.payload?.message || "Search failed.";
      })

      // ---------- follow / unfollow (optimistic) ----------
      .addCase(toggleFollow.pending, (state, action) => {
        updateUserEverywhere(state, action.meta.arg.id, (user) => {
          user.is_following = !user.is_following;
          user.followers_count += user.is_following ? 1 : -1;
        });
      })
      .addCase(toggleFollow.fulfilled, (state, action) => {
        const { id, followers_count, is_following } = action.payload;
        updateUserEverywhere(state, id, (user) => {
          user.followers_count = followers_count; // the server value is the truth
          user.is_following = is_following;
        });
      })
      .addCase(toggleFollow.rejected, (state, action) => {
        updateUserEverywhere(state, action.meta.arg.id, (user) => {
          user.is_following = !user.is_following; // undo
          user.followers_count += user.is_following ? 1 : -1;
        });
      })

      // ---------- toggleSave: keep is_saved in sync on a user's profile posts (NEW) ----------
      .addCase(toggleSave.pending, (state, action) => {
        const post = state.posts.items.find((p) => p.slug === action.meta.arg.slug);
        if (post) post.is_saved = !post.is_saved;
      })
      .addCase(toggleSave.fulfilled, (state, action) => {
        const post = state.posts.items.find((p) => p.slug === action.payload.slug);
        if (post) post.is_saved = action.payload.is_saved; // server truth
      })
      .addCase(toggleSave.rejected, (state, action) => {
        const post = state.posts.items.find((p) => p.slug === action.meta.arg.slug);
        if (post) post.is_saved = !post.is_saved; // undo
      });
  },
});

export const { clearProfile, clearList, clearSearch } = followsSlice.actions;

// ============================================================
// 3) SELECTORS
// ============================================================
export const selectProfile = (state) => state.follows.profile;
export const selectUserPosts = (state) => state.follows.posts;
export const selectFollowList = (state) => state.follows.list;
export const selectUserSearch = (state) => state.follows.search;

export default followsSlice.reducer;