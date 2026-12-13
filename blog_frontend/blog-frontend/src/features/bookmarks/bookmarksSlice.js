import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../../api/axios";
import { parseError } from "../auth/authSlice";

const PAGE_SIZE = 9; // backend SavedPagination.page_size

// arg = { slug, isSaved } (isSaved = current state, true means we will unsave)
export const toggleSave = createAsyncThunk(
  "bookmarks/toggleSave",
  async ({ slug, isSaved }, { rejectWithValue }) => {
    try {
      const response = isSaved ? await api.delete(`posts/${slug}/save/`) : await api.post(`posts/${slug}/save/`);
      return { slug, ...response.data }; // { slug, is_saved }
    } catch (error) {
      return rejectWithValue({ ...parseError(error), slug });
    }
  }
);

// arg = { page }
export const fetchSaved = createAsyncThunk("bookmarks/fetchSaved", async ({ page = 1 } = {}, { rejectWithValue }) => {
  try {
    const response = await api.get("saved/", { params: { page } });
    return { ...response.data, page };
  } catch (error) {
    return rejectWithValue(parseError(error));
  }
});

const initialState = {
  items: [],
  count: 0,
  page: 1,
  totalPages: 1,
  isLoading: false,
  error: null,
  requestId: null, // latest request (ignore stale responses)
};

const bookmarksSlice = createSlice({
  name: "bookmarks",
  initialState,
  reducers: {
    clearSaved() {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSaved.pending, (state, action) => {
        state.isLoading = true;
        state.error = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchSaved.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        const { results, count, page } = action.payload;
        state.items = results;
        state.count = count;
        state.page = page;
        state.totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
        state.isLoading = false;
      })
      .addCase(fetchSaved.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.isLoading = false;
        state.error = action.payload?.message || "Saved posts could not be loaded.";
      })

      // Unsave from the Saved page: remove the card at once (optimistic)
      .addCase(toggleSave.pending, (state, action) => {
        const { slug, isSaved } = action.meta.arg;
        if (isSaved) {
          const before = state.items.length;
          state.items = state.items.filter((p) => p.slug !== slug);
          if (state.items.length < before) state.count -= 1;
        }
      })
      // If unsave failed, the card was removed locally: reload the list from the page
      .addCase(toggleSave.rejected, (state) => {
        state.requestId = null; // the page will refetch (see Saved.jsx error handling)
      });
  },
});

export const { clearSaved } = bookmarksSlice.actions;

export const selectSaved = (state) => state.bookmarks;

export default bookmarksSlice.reducer;