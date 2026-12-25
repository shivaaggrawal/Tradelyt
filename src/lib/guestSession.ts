"use client";

const GUEST_SESSION_KEY = "traydelyt_guest_session_id";

export function getOrCreateGuestSessionId(): string {
  if (typeof window === "undefined") return "";
  let sessionId = window.localStorage.getItem(GUEST_SESSION_KEY);
  if (!sessionId) {
    sessionId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_SESSION_KEY, sessionId);
  }
  return sessionId;
}
