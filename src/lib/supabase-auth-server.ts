import type { SupabaseAuthSession, SupabaseAuthUser } from "@/lib/supabase-auth-types";

type SupabaseAuthConfig = {
  baseUrl: string;
  headers: HeadersInit;
};

function isValidSupabaseUrl(value: string | undefined) {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isSupabaseAuthConfigured() {
  return (
    isValidSupabaseUrl(process.env.SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

function getSupabaseAuthConfig(): SupabaseAuthConfig | null {
  if (!isSupabaseAuthConfigured()) {
    return null;
  }

  const supabaseUrl = process.env.SUPABASE_URL!.replace(/\/$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  return {
    baseUrl: `${supabaseUrl}/auth/v1`,
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    },
  };
}

async function readJson(response: Response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { raw: text };
  }
}

function extractErrorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const message =
      record.msg ?? record.error_description ?? record.error ?? record.message;

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
}

function normalizeSession(payload: Record<string, unknown>) {
  const user = payload.user as Record<string, unknown> | undefined;
  const expiresAt =
    typeof payload.expires_at === "number"
      ? payload.expires_at
      : Math.floor(Date.now() / 1000) +
        (typeof payload.expires_in === "number" ? payload.expires_in : 0);

  return {
    access_token: String(payload.access_token ?? ""),
    token_type: String(payload.token_type ?? "bearer"),
    expires_in: Number(payload.expires_in ?? 0),
    expires_at: expiresAt,
    refresh_token: String(payload.refresh_token ?? ""),
    user: {
      id: String(user?.id ?? ""),
      email: typeof user?.email === "string" ? user.email : null,
    } satisfies SupabaseAuthUser,
  } satisfies SupabaseAuthSession;
}

export async function createSupabaseAuthUser(input: {
  email: string;
  password: string;
}) {
  const config = getSupabaseAuthConfig();

  if (!config) {
    throw new Error("Supabase auth is not configured.");
  }

  const response = await fetch(`${config.baseUrl}/admin/users`, {
    method: "POST",
    headers: config.headers,
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      email_confirm: true,
    }),
  });

  const payload = await readJson(response);

  if (!response.ok) {
    throw new Error(
      extractErrorMessage(payload, "Failed to create the Supabase account.")
    );
  }

  return payload;
}

export async function signInWithPassword(input: {
  email: string;
  password: string;
}) {
  const config = getSupabaseAuthConfig();

  if (!config) {
    throw new Error("Supabase auth is not configured.");
  }

  const response = await fetch(
    `${config.baseUrl}/token?grant_type=password`,
    {
      method: "POST",
      headers: config.headers,
      body: JSON.stringify({
        email: input.email,
        password: input.password,
      }),
    }
  );

  const payload = await readJson(response);

  if (!response.ok || !payload || typeof payload !== "object") {
    throw new Error(
      extractErrorMessage(payload, "Failed to sign in with Supabase.")
    );
  }

  return normalizeSession(payload as Record<string, unknown>);
}

export async function refreshSupabaseSession(refreshToken: string) {
  const config = getSupabaseAuthConfig();

  if (!config) {
    throw new Error("Supabase auth is not configured.");
  }

  const response = await fetch(`${config.baseUrl}/token?grant_type=refresh_token`, {
    method: "POST",
    headers: config.headers,
    body: JSON.stringify({
      refresh_token: refreshToken,
    }),
  });

  const payload = await readJson(response);

  if (!response.ok || !payload || typeof payload !== "object") {
    throw new Error(
      extractErrorMessage(payload, "Failed to refresh the Supabase session.")
    );
  }

  return normalizeSession(payload as Record<string, unknown>);
}
