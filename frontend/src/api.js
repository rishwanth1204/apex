// api.js — all fetch calls to the backend

const BASE = (import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api";

function getToken() {
  return localStorage.getItem("apex_token");
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${res.status}: ${data.error || "Request failed"}`);
  return data;
}

// ─── Auth ──────────────────────────────────────────────────────────────────────
export const register = (name, email, password) =>
  request("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) });

export const login = (email, password) =>
  request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });

export const getMe = () => request("/auth/me");

export const googleLogin = (credential) =>
  request("/auth/google", { method: "POST", body: JSON.stringify({ credential }) });

export const updateProfilePic = (profile_pic) =>
  request("/auth/profile-pic", { method: "PUT", body: JSON.stringify({ profile_pic }) });

// ─── Subjects ─────────────────────────────────────────────────────────────────
export const getSubjects = () => request("/subjects");
export const getConcepts = (subjectId) => request(`/subjects/${subjectId}/concepts`);
export const createSubject = (name, color, icon) =>
  request("/subjects", { method: "POST", body: JSON.stringify({ name, color, icon }) });
export const deleteSubject = (id) => request(`/subjects/${id}`, { method: "DELETE" });

// ─── Concepts ─────────────────────────────────────────────────────────────────
export const createConcept = (subject_id, name) =>
  request("/concepts", { method: "POST", body: JSON.stringify({ subject_id, name }) });
export const updateMastery = (id, mastery) =>
  request(`/concepts/${id}/mastery`, { method: "PATCH", body: JSON.stringify({ mastery }) });
export const deleteConcept = (id) => request(`/concepts/${id}`, { method: "DELETE" });

// ─── Sessions ─────────────────────────────────────────────────────────────────
export const getSessions = () => request("/sessions");
export const getWeekly = () => request("/sessions/weekly");
export const getStats = () => request("/sessions/stats");
export const logSession = (concept_id, score, duration = 30, notes = "") =>
  request("/sessions", { method: "POST", body: JSON.stringify({ concept_id, score, duration, notes }) });

// ─── Staff ────────────────────────────────────────────────────────────────────
export const getStaffUsers    = () => request("/staff/users");
export const getStaffSubjects = () => request("/staff/subjects");
export const getStaffConcepts = () => request("/staff/concepts");
export const getStaffSessions = () => request("/staff/sessions");

// ─── Assistant ───────────────────────────────────────────────────────────────
export const assistantChat = (message) =>
  request("/assistant/chat", { method: "POST", body: JSON.stringify({ message }) });

export async function assistantChatStream(message, { onChunk, onDone } = {}) {
  const token = getToken();
  const res = await fetch(`${BASE}/assistant/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message }),
  });

  if (!res.ok) {
    let errMsg = `${res.status}: Stream request failed`;
    try {
      const maybeJson = await res.json();
      errMsg = `${res.status}: ${maybeJson?.error || "Stream request failed"}`;
    } catch {
      // ignore JSON parse failure, keep default message
    }
    throw new Error(errMsg);
  }

  if (!res.body) {
    throw new Error("Streaming not supported by browser/environment");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (chunk && typeof onChunk === "function") onChunk(chunk);
  }

  if (typeof onDone === "function") onDone();
}
