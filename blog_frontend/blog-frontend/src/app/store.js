import { configureStore } from "@reduxjs/toolkit";
import { setAuthFailureHandler } from "../api/axios";
import authReducer, { sessionExpired } from "../features/auth/authSlice";
import postsReducer from "../features/posts/postsSlice";
import commentsReducer from "../features/comments/commentsSlice"; 
import followsReducer from "../features/follows/followsSlice";
import bookmarksReducer from "../features/bookmarks/bookmarksSlice";


// ============================================================
// 1) CREATE STORE
// ============================================================
export const store = configureStore({
  reducer: {
    auth: authReducer,   // state.auth.user, state.auth.isLoading ...
    posts: postsReducer, // (NEW) state.posts.list, state.posts.myList ...
    comments: commentsReducer, // (NEW)
    follows: followsReducer,
    bookmarks: bookmarksReducer,


  },
});

// ============================================================
// 2) GIVE LOGOUT HANDLER TO AXIOS (solution to circular import)
// ============================================================
setAuthFailureHandler(() => {
  store.dispatch(sessionExpired());
});