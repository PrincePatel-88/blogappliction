import api from "./axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

// Read a cookie value (only works for non-HttpOnly cookies such as csrftoken)
function getCookie(name) {
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

// Create a random conversation id (letters/digits only, matches the backend regex)
export function newConversationId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Send one request. Separated so we can retry it once after a token refresh.
function sendRequest(body, signal) {
  return fetch(`${API_URL}/ai/ask/`, {
    method: "POST",
    credentials: "include", // send auth cookies
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": getCookie("csrftoken") || "",
    },
    body: JSON.stringify(body),
  });
}

// Turn an error response (400/401/403/404/429) into a readable message
async function readErrorMessage(response) {
  if (response.status === 429) return "Too many questions. Please wait a minute and try again.";
  if (response.status === 401) return "Please log in to use Ask AI.";
  if (response.status === 404) return "This post is not available.";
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
 * Ask the AI and stream the answer.
 * params: { question, postSlug?, conversationId }
 * handlers: { onToken, onFinal, onError }
 * signal: AbortController signal (to stop the answer)
 */
export async function askAi({ question, postSlug, conversationId }, { onToken, onFinal, onError }, signal) {
  const body = { question, conversation_id: conversationId };
  if (postSlug) body.post_slug = postSlug;

  try {
    let response = await sendRequest(body, signal);

    // Access token expired: refresh once, then retry the same request
    if (response.status === 401) {
      try {
        await api.post("auth/refresh/");
      } catch {
        onError("Your session has expired. Please log in again.");
        return;
      }
      response = await sendRequest(body, signal);
    }

    if (!response.ok) {
      onError(await readErrorMessage(response));
      return;
    }

    // Read the stream chunk by chunk
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // A complete SSE message ends with a blank line
      const messages = buffer.split("\n\n");
      buffer = messages.pop(); // the last piece may be incomplete, keep it

      for (const message of messages) {
        if (!message.startsWith("data: ")) continue;
        let event;
        try {
          event = JSON.parse(message.slice(6));
        } catch {
          continue; // ignore a broken message
        }

        if (event.type === "token") onToken(event.text);
        else if (event.type === "final") onFinal({ answer: event.answer, sources: event.sources || [] });
        else if (event.type === "error") onError(event.message);
      }
    }
  } catch (error) {
    // AbortError means the user pressed Stop, not a real failure
    if (error.name === "AbortError") return;
    onError("Could not connect to the server. Please check your connection.");
  }
}