import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type SparkProjectStatus = "generated" | "deployed";

export type SparkProjectSummary = {
  id: string;
  prompt: string;
  preview_url: string | null;
  deploy_url: string | null;
  status: SparkProjectStatus;
  created_at: string;
};

type SparkProjectInsert = {
  email: string | null;
  prompt: string;
  generated_code: string;
  preview_url: string | null;
  deploy_url: string | null;
  status: SparkProjectStatus;
};

type SparkProjectUpdate = {
  deploy_url?: string | null;
  status?: SparkProjectStatus;
};

type ProjectHistoryResponse = {
  projects: SparkProjectSummary[];
  storageEnabled: boolean;
};

let supabaseAdmin: SupabaseClient | null = null;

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

export function isSupabaseConfigured() {
  return (
    isValidSupabaseUrl(process.env.SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

function getSupabaseAdmin() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (!supabaseAdmin) {
    supabaseAdmin = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }

  return supabaseAdmin;
}

export async function createSparkProjectRecord(input: {
  email: string | null;
  prompt: string;
  generatedCode: string;
  previewUrl: string;
}) {
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("spark_projects")
    .insert({
      email: input.email,
      prompt: input.prompt,
      generated_code: input.generatedCode,
      preview_url: input.previewUrl,
      deploy_url: null,
      status: "generated",
    } satisfies SparkProjectInsert)
    .select("id")
    .single();

  if (error) {
    console.warn("Supabase insert failed:", error.message);
    return null;
  }

  return data?.id ?? null;
}

export async function updateSparkProjectRecord(
  projectId: string,
  updates: SparkProjectUpdate
) {
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return false;
  }

  const { error } = await supabase
    .from("spark_projects")
    .update(updates)
    .eq("id", projectId);

  if (error) {
    console.warn("Supabase update failed:", error.message);
    return false;
  }

  return true;
}

export async function listSparkProjects(email: string, limit = 8) {
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return {
      projects: [] as SparkProjectSummary[],
      storageEnabled: false,
    } satisfies ProjectHistoryResponse;
  }

  const { data, error } = await supabase
    .from("spark_projects")
    .select("id, prompt, preview_url, deploy_url, status, created_at")
    .eq("email", email)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.warn("Supabase history query failed:", error.message);
    return {
      projects: [] as SparkProjectSummary[],
      storageEnabled: true,
    } satisfies ProjectHistoryResponse;
  }

  return {
    projects: (data ?? []).map((project) => project as SparkProjectSummary),
    storageEnabled: true,
  } satisfies ProjectHistoryResponse;
}

export function hasProjectStorage() {
  return isSupabaseConfigured();
}
