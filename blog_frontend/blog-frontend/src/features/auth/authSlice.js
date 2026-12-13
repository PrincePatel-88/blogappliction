import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import api from "../../api/axios";

// ============================================================
// 1) ERROR PARSER: normalizes different backend errors into a single shape
// ============================================================
// Output is always: { message: "string", fieldErrors: { field: "string" } }
export function parseError(error) {
  if (!error.response) {
    return {
      message:
        error.code === "ECONNABORTED"
          ? "Server took too long to respond. Please try again."
          : "Could not connect to the server. Check your internet connection or server.",
      fieldErrors: {},
    };
  }

  const { status, data } = error.response;

  if (status === 429) {
    return {
      message: "Too many attempts. Please try again after a little while.",
      fieldErrors: {},
    };
  }

  if (status >= 500) {
    return { message: "Something went wrong on the server. Please try again later.", fieldErrors: {} };
  }

  if (data && typeof data === "object" && !Array.isArray(data)) {
    const fieldErrors = {};
    let message = "";

    for (const [key, value] of Object.entries(data)) {
      const text = Array.isArray(value) ? value.join(" ") : String(value);

      if (key === "detail" || key === "non_field_errors") {
        message = text;
      } else {
        fieldErrors[key] = text;
      }
    }

    if (!message && Object.keys(fieldErrors).length > 0) {
      message = "There are some errors in the form. Please check below.";
    }
    if (message || Object.keys(fieldErrors).length > 0) {
      return { message, fieldErrors };
    }
  }

  return { message: "Something went wrong. Please try again.", fieldErrors: {} };
}

// ============================================================
// 2) THUNKS: API calls (async tasks)
// ============================================================
export const fetchMe = createAsyncThunk("auth/fetchMe", async (_, { rejectWithValue }) => {
  try {
    const response = await api.get("auth/me/");
    return response.data;
  } catch (error) {
    return rejectWithValue(parseError(error));
  }
});

export const loginUser = createAsyncThunk("auth/login", async (credentials, { rejectWithValue }) => {
  try {
    const response = await api.post("auth/login/", credentials);
    return response.data.user;
  } catch (error) {
    return rejectWithValue(parseError(error));
  }
});

export const registerUser = createAsyncThunk("auth/register", async (formData, { rejectWithValue }) => {
  try {
    const response = await api.post("auth/register/", formData);
    return response.data.user;
  } catch (error) {
    return rejectWithValue(parseError(error));
  }
});

export const logoutUser = createAsyncThunk("auth/logout", async () => {
  try {
    await api.post("auth/logout/");
  } catch {
    // Should still log out from UI even if the server fails
  }
});

// (NEW) Profile update: first_name, last_name, phone, bio
export const updateProfile = createAsyncThunk(
  "auth/updateProfile",
  async (profileData, { rejectWithValue }) => {
    try {
      const response = await api.patch("auth/profile/", profileData);
      return response.data; // backend returns full user (with nested profile)
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  }
);

// ============================================================
// 3) SLICE: state + reducers
// ============================================================
const initialState = {
  user: null,
  isInitializing: true,
  isLoading: false,
  error: null,
  fieldErrors: {},

  // (NEW) Separate state for profile update
  isUpdating: false,
  updateError: null,
  updateFieldErrors: {},
};

const authSlice = createSlice({
  name: "auth",
  initialState,

  reducers: {
    clearAuthError(state) {
      state.error = null;
      state.fieldErrors = {};
    },
    // (NEW) Clear old errors when opening the profile page / clicking Cancel
    clearProfileError(state) {
      state.updateError = null;
      state.updateFieldErrors = {};
    },
    sessionExpired(state) {
      state.user = null;
      state.isInitializing = false;
    },
  },

  extraReducers: (builder) => {
    builder
      // ---------- fetchMe ----------
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isInitializing = false;
      })
      .addCase(fetchMe.rejected, (state) => {
        state.user = null;
        state.isInitializing = false;
      })

      // ---------- loginUser ----------
      .addCase(loginUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
        state.fieldErrors = {};
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload?.message || "Login failed.";
        state.fieldErrors = action.payload?.fieldErrors || {};
      })

      // ---------- registerUser ----------
      .addCase(registerUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
        state.fieldErrors = {};
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload?.message || "Signup failed.";
        state.fieldErrors = action.payload?.fieldErrors || {};
      })

      // ---------- logoutUser ----------
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.error = null;
        state.fieldErrors = {};
        state.updateError = null; // (NEW) also clear profile errors
        state.updateFieldErrors = {};
      })

      // ---------- (NEW) updateProfile ----------
      .addCase(updateProfile.pending, (state) => {
        state.isUpdating = true;
        state.updateError = null;
        state.updateFieldErrors = {};
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.isUpdating = false;
        state.user = action.payload; // replace old user with new one: UI updates automatically
      })
      .addCase(updateProfile.rejected, (state, action) => {
        state.isUpdating = false;
        state.updateError = action.payload?.message || "Could not save profile.";
        state.updateFieldErrors = action.payload?.fieldErrors || {};
      });
  },
});

export const { clearAuthError, clearProfileError, sessionExpired } = authSlice.actions;

// ============================================================
// 4) SELECTORS
// ============================================================
export const selectUser = (state) => state.auth.user;
export const selectIsAuthenticated = (state) => Boolean(state.auth.user);
export const selectIsInitializing = (state) => state.auth.isInitializing;
export const selectIsLoading = (state) => state.auth.isLoading;
export const selectAuthError = (state) => state.auth.error;
export const selectFieldErrors = (state) => state.auth.fieldErrors;

// (NEW) Profile selectors
export const selectIsUpdating = (state) => state.auth.isUpdating;
export const selectUpdateError = (state) => state.auth.updateError;
export const selectUpdateFieldErrors = (state) => state.auth.updateFieldErrors;

export default authSlice.reducer;