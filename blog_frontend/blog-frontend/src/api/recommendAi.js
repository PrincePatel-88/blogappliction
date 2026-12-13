import api from "./axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

// Read a cookie value (works only for non-HttpOnly cookies such as csrftoken)
function getCookie(name) {
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

function sendRequest(body, signal) {
  return fetch(`${API_URL}/ai/recommend/`, {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": getCookie("csrftoken") || "",
    },
    body: JSON.stringify(body),
  });
}

async function readErrorMessage(response) {
  if (response.status === 429) return "Too many requests. Please wait a minute and try again.";
  if (response.status === 401) return "Please log in to get recommendations.";
  try {
    const data = await response.json();
    if (data.detail) return data.detail;
    const first = Object.values(data)[0];
    return Array.isArray(first) ? first[0] : String(first);
  } catch {
    return "Something went wrong. Please try again.";
  }
}

/**
 * Ask the recommender agent. Streams progress, then one result.
 * handlers: { onProgress(message), onResult({ results, message }), onError(message) }
 */
export async function recommendBlogs(query, { onProgress, onResult, onError }, signal) {
  try {
    let response = await sendRequest({ query }, signal);

    // Access token expired: refresh once and retry
    if (response.status === 401) {
      try {
        await api.post("auth/refresh/");
      } catch {
        onError("Your session has expired. Please log in again.");
        return;
      }
      response = await sendRequest({ query }, signal);
    }

    if (!response.ok) {
      onError(await readErrorMessage(response));
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finished = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const messages = buffer.split("\n\n");
      buffer = messages.pop(); // last piece may be incomplete

      for (const message of messages) {
        if (!message.startsWith("data: ")) continue;
        let event;
        try {
          event = JSON.parse(message.slice(6));
        } catch {
          continue;
        }
        if (event.type === "progress") onProgress?.(event.message);
        else if (event.type === "result") {
          finished = true;
          onResult({ results: event.results, message: event.message });
        } else if (event.type === "error") {
          finished = true;
          onError(event.message);
        }
      }
    }

    if (!finished) onError("The connection was interrupted. Please try again.");
  } catch (error) {
    if (error.name === "AbortError") return; // user pressed Stop
    onError("Could not connect to the server. Please check your connection.");
  }
}

// "For you" feed (no LLM, plain JSON). Returns [{ post, reason, match }]
export async function fetchForYou() {
  const response = await api.get("ai/for-you/");
  return response.data.results;
}