import api from "./axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

// Read a cookie value (works only for non-HttpOnly cookies such as csrftoken)
function getCookie(name) {
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

// Random session id (letters/digits only, matches the backend regex)
export function newSessionId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return "w" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Send one request. JSON bodies get a Content-Type header; FormData must not.
function sendRequest(path, body, signal) {
  const isForm = body instanceof FormData;
  return fetch(`${API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      "X-CSRFToken": getCookie("csrftoken") || "",
    },
    body: isForm ? body : JSON.stringify(body),
  });
}

// Send, and if the access token expired, refresh once and retry
async function sendWithRefresh(path, body, signal) {
  let response = await sendRequest(path, body, signal);
  if (response.status === 401) {
    await api.post("auth/refresh/"); // throws if the session is really over
    response = await sendRequest(path, body, signal);
  }
  return response;
}

// Convert an error response into a readable message
async function readErrorMessage(response) {
  if (response.status === 429) return "Too many requests. Please wait a minute and try again.";
  if (response.status === 401) return "Please log in to use the AI Writer.";
  try {
    const data = await response.json();
    if (data.detail) return data.detail;
    const first = Object.values(data)[0];
    return Array.isArray(first) ? first[0] : String(first);
  } catch {
    return "Something went wrong. Please try again.";
  }
}

// Read an SSE stream and call the matching handler for every event
async function readStream(response, handlers) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const messages = buffer.split("\n\n");
    buffer = messages.pop(); // the last piece may be incomplete

    for (const message of messages) {
      if (!message.startsWith("data: ")) continue;
      let event;
      try {
        event = JSON.parse(message.slice(6));
      } catch {
        continue;
      }
      if (event.type === "progress") handlers.onProgress?.(event.message);
      else if (event.type === "draft") handlers.onDraft?.(event.draft);
      else if (event.type === "done") handlers.onDone?.(event.result);
      else if (event.type === "error") handlers.onError?.(event.message);
    }
  }
}

// Shared runner for the two streaming calls
async function streamCall(path, body, handlers, signal) {
  try {
    const response = await sendWithRefresh(path, body, signal);
    if (!response.ok) {
      handlers.onError?.(await readErrorMessage(response));
      return;
    }
    await readStream(response, handlers);
  } catch (error) {
    if (error.name === "AbortError") return; // user pressed Stop
    handlers.onError?.(
      error.response?.status === 401
        ? "Your session has expired. Please log in again."
        : "Could not connect to the server. Please check your connection."
    );
  }
}

/**
 * Start the writer agent. Streams progress, then a draft to review.
 * params: { sessionId, topic, tone, length }
 */
export function startWriter({ sessionId, topic, tone, length }, handlers, signal) {
  return streamCall(
    "/ai/writer/start/",
    { session_id: sessionId, topic, tone, length },
    handlers,
    signal
  );
}

/**
 * Ask the agent to revise the draft. Streams progress, then a new draft.
 * params: { sessionId, feedback }
 */
export function reviseWriter({ sessionId, feedback }, handlers, signal) {
  const form = new FormData();
  form.append("session_id", sessionId);
  form.append("action", "revise");
  form.append("feedback", feedback);
  return streamCall("/ai/writer/decision/", form, handlers, signal);
}

/**
 * Approve (save the post) or cancel. Returns the result object.
 * params: { sessionId, action: "approve" | "cancel", status?: "draft" | "published", coverImage?: File }
 * Throws an Error with a readable message on failure.
 */
export async function decideWriter({ sessionId, action, status = "draft", coverImage }) {
  const form = new FormData();
  form.append("session_id", sessionId);
  form.append("action", action);
  if (action === "approve") {
    form.append("status", status);
    if (coverImage) form.append("cover_image", coverImage);
  }

  let response;
  try {
    response = await sendWithRefresh("/ai/writer/decision/", form);
  } catch {
    throw new Error("Could not connect to the server. Please try again.");
  }
  if (!response.ok) throw new Error(await readErrorMessage(response));
  return response.json();
}