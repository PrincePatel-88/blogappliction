import axios from "axios";

// ============================================================
// 1) AXIOS INSTANCE
// ============================================================
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
  withCredentials: true, // cookies will be sent with every request (auth won't work without this)
  headers: { "Content-Type": "application/json" },
  timeout: 15000, // fail request if no response within 15 sec
});

// ============================================================
// 2) CSRF: helper to read token from cookie
// ============================================================
function getCookie(name) {
  // document.cookie is a long string: "a=1; csrftoken=xyz; b=2"
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

// This runs BEFORE every request is sent
api.interceptors.request.use((config) => {
  const method = (config.method || "get").toUpperCase();

  // Attach CSRF header only on state-changing requests
  if (!SAFE_METHODS.includes(method)) {
    const csrfToken = getCookie("csrftoken");
    if (csrfToken) {
      config.headers["X-CSRFToken"] = csrfToken;
    }
  }
  return config;
});

// ============================================================
// 3) LOGOUT CALLBACK (to avoid circular imports)
// ============================================================
// If axios.js imports store directly, it creates a loop (store -> authSlice -> axios -> store).
// Therefore, store.js will "register" a function here later.
let onAuthFailure = null;

export function setAuthFailureHandler(handler) {
  onAuthFailure = handler;
}

// ============================================================
// 4) SINGLE-FLIGHT REFRESH
// ============================================================
let refreshPromise = null; // if a refresh is in progress, its promise will stay here

function refreshAccessToken() {
  // If a refresh is already running, don't make a NEW call; wait for that same one
  if (!refreshPromise) {
    refreshPromise = api
      .post("auth/refresh/")
      .catch((error) => {
        // Logout only when the server explicitly rejects (401/403). Do not logout on network error.
        if (error.response && onAuthFailure) {
          onAuthFailure();
        }
        throw error;
      })
      .finally(() => {
        refreshPromise = null; // reset for next time
      });
  }
  return refreshPromise;
}

// Do NOT try to refresh on 401 for these URLs (otherwise infinite loop or wrong behavior)
const NO_REFRESH_URLS = ["auth/login/", "auth/register/", "auth/refresh/", "auth/logout/"];

// ============================================================
// 5) RESPONSE INTERCEPTOR: refresh + retry on 401
// ============================================================
api.interceptors.response.use(
  (response) => response, // success: return as is

  async (error) => {
    const originalRequest = error.config;

    // Network error or missing config: cannot handle here
    if (!error.response || !originalRequest) {
      return Promise.reject(error);
    }

    const url = originalRequest.url || "";
    const isAuthEndpoint = NO_REFRESH_URLS.some((path) => url.includes(path));

    // Only on 401, only one retry, and excluding auth endpoints
    if (error.response.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true; // flag: this request will not be retried again

      try {
        await refreshAccessToken(); // new cookies have been set in the browser
        return api(originalRequest); // resend the same request
      } catch (refreshError) {
        return Promise.reject(refreshError); // refresh failed: logout will have happened
      }
    }

    return Promise.reject(error);
  }
);

export default api;