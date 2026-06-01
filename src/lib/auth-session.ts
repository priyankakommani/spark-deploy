"use client";

import type { SupabaseAuthSession } from "@/lib/supabase-auth-types";

const AUTH_SESSION_STORAGE_KEY = "spark_supabase_session";
const EXPIRY_SKEW_SECONDS = 30;

function isSessionShape(value: unknown): value is SupabaseAuthSession {
  if (!value || typeof value !== "object") {
    return false;
  }

  const session = value as Partial<SupabaseAuthSession>;

  return (
    typeof session.access_token === "string" &&
    typeof session.refresh_token === "string" &&
    typeof session.expires_at === "number" &&
    Boolean(session.user) &&
    typeof session.user?.id === "string"
  );
}

export function loadStoredAuthSession() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as unknown;

    if (!isSessionShape(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredAuthSession(session: SupabaseAuthSession) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredAuthSession() {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
}

export function isStoredAuthSessionExpired(session: SupabaseAuthSession) {
  const expiryThreshold = Date.now() / 1000 + EXPIRY_SKEW_SECONDS;
  return session.expires_at <= expiryThreshold;
}
