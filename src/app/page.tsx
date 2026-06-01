"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  clearStoredAuthSession,
  isStoredAuthSessionExpired,
  loadStoredAuthSession,
  saveStoredAuthSession,
} from "@/lib/auth-session";
import type { SupabaseAuthSession } from "@/lib/supabase-auth-types";

type ProjectSummary = {
  id: string;
  prompt: string;
  preview_url: string | null;
  deploy_url: string | null;
  status: "generated" | "deployed";
  created_at: string;
};

type ProjectHistoryResponse = {
  projects: ProjectSummary[];
  storageEnabled: boolean;
};

async function fetchProjectHistory(email: string) {
  const response = await fetch(
    `/api/projects?email=${encodeURIComponent(email)}`
  );
  if (!response.ok) throw new Error("Unable to load project history");
  return (await response.json()) as ProjectHistoryResponse;
}

async function loginWithSupabase(email: string, password: string) {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = (await response.json()) as {
    error?: string;
    session?: SupabaseAuthSession;
  };
  if (!response.ok || !data.session)
    throw new Error(data.error || "Unable to log in right now.");
  return data.session;
}

async function signUpWithSupabase(email: string, password: string) {
  const response = await fetch("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = (await response.json()) as { error?: string };
  if (!response.ok)
    throw new Error(data.error || "Unable to create your account right now.");
}

async function refreshSupabaseSession(refreshToken: string) {
  const response = await fetch("/api/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  const data = (await response.json()) as {
    error?: string;
    session?: SupabaseAuthSession;
  };
  if (!response.ok || !data.session)
    throw new Error(data.error || "Unable to refresh your session.");
  return data.session;
}

function formatProjectTimestamp(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function truncatePrompt(prompt: string, maxLength = 92) {
  const cleaned = prompt.trim().replace(/\s+/g, " ");
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}...`;
}

function statusLabel(status: ProjectSummary["status"]) {
  return status === "deployed" ? "Deployed" : "Saved";
}

export default function Home() {
  const [session, setSession] = useState<SupabaseAuthSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");

  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [generationError, setGenerationError] = useState("");

  const [previewUrl, setPreviewUrl] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);

  const [deployUrl, setDeployUrl] = useState("");
  const [deployError, setDeployError] = useState("");
  const [deploying, setDeploying] = useState(false);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState("");
  const [storageEnabled, setStorageEnabled] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);

  const isLoggedIn = Boolean(session);
  const currentEmail = session?.user.email?.trim() || email.trim();

  const clearWorkspaceState = () => {
    setPrompt("");
    setLoading(false);
    setGenerationError("");
    setPreviewUrl("");
    setGeneratedCode("");
    setProjectId(null);
    setDeployUrl("");
    setDeployError("");
    setDeploying(false);
    setProjects([]);
    setProjectsLoading(false);
    setProjectsError("");
    setStorageEnabled(false);
    setHistoryOpen(false);
  };

  const loadProjects = async (addr: string) => {
    if (!addr) return;
    try {
      const data = await fetchProjectHistory(addr);
      setProjects(data.projects);
      setStorageEnabled(data.storageEnabled);
      setProjectsError("");
    } catch {
      setProjects([]);
      setStorageEnabled(false);
      setProjectsError("Cloud project history is unavailable right now.");
    }
  };

  // Restore session on mount
  useEffect(() => {
    let active = true;
    const restore = async () => {
      const stored = loadStoredAuthSession();
      if (!stored) { if (active) setAuthReady(true); return; }
      try {
        const next = isStoredAuthSessionExpired(stored)
          ? await refreshSupabaseSession(stored.refresh_token)
          : stored;
        if (!active) return;
        saveStoredAuthSession(next);
        setSession(next);
        setEmail(next.user.email ?? "");
      } catch {
        clearStoredAuthSession();
        if (active) { setSession(null); setEmail(""); }
      } finally {
        if (active) setAuthReady(true);
      }
    };
    restore();
    return () => { active = false; };
  }, []);

  // Load project history whenever the user is logged in
  useEffect(() => {
    if (!isLoggedIn || !currentEmail) return;
    let active = true;
    const run = async () => {
      setProjectsLoading(true);
      try {
        const data = await fetchProjectHistory(currentEmail);
        if (!active) return;
        setProjects(data.projects);
        setStorageEnabled(data.storageEnabled);
        setProjectsError("");
      } catch {
        if (!active) return;
        setProjects([]);
        setStorageEnabled(false);
        setProjectsError("Cloud project history is unavailable right now.");
      } finally {
        if (active) setProjectsLoading(false);
      }
    };
    run();
    return () => { active = false; };
  }, [currentEmail, isLoggedIn]);

  const handleAuth = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password.trim()) {
      setAuthError("Email and password are required.");
      return;
    }
    try {
      if (isLoginMode) {
        const next = await loginWithSupabase(trimmedEmail, password);
        saveStoredAuthSession(next);
        setSession(next);
        setEmail(next.user.email ?? trimmedEmail);
        setPassword("");
        clearWorkspaceState();
        return;
      }
      await signUpWithSupabase(trimmedEmail, password);
      setAuthSuccess("Account created successfully. Please sign in.");
      setIsLoginMode(true);
      setPassword("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  const handleLogout = () => {
    clearStoredAuthSession();
    setSession(null);
    setEmail("");
    setPassword("");
    setIsLoginMode(true);
    setAuthError("");
    setAuthSuccess("");
    clearWorkspaceState();
  };

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) { setGenerationError("Please describe the app you want to build."); return; }
    if (!isLoggedIn || !currentEmail) { setGenerationError("Please sign in before generating."); return; }
    setLoading(true);
    setGenerationError("");
    setPreviewUrl("");
    setDeployUrl("");
    setDeployError("");
    setGeneratedCode("");
    setProjectId(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmedPrompt, email: currentEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong generating the app.");
      if (data.previewUrl && data.code) {
        setPreviewUrl(data.previewUrl);
        setGeneratedCode(data.code);
        setProjectId(data.projectId ?? null);
        await loadProjects(currentEmail);
      } else {
        throw new Error("The generator returned an incomplete response.");
      }
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeploy = async () => {
    if (!generatedCode) { setDeployError("Generate a preview before deploying."); return; }
    setDeploying(true);
    setDeployError("");
    try {
      const res = await fetch("/api/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: generatedCode, projectId }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Failed to deploy.");
      if (data.url) {
        setDeployUrl(data.url);
        if (currentEmail) await loadProjects(currentEmail);
      } else {
        throw new Error("Deployment completed without a URL.");
      }
    } catch (err) {
      setDeployError(err instanceof Error ? err.message : "Failed to connect to deployment server.");
    } finally {
      setDeploying(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center px-4">
        <div className="rounded-[2rem] border border-white/10 bg-white/5 px-6 py-5 text-sm text-slate-300 shadow-2xl backdrop-blur">
          Checking your session...
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <div className="mx-auto flex min-h-screen max-w-7xl items-center px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid w-full gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8 shadow-2xl shadow-black/20 backdrop-blur">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-cyan-300/80">
                Spark Deploy
              </p>
              <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl">
                From Prompt to Production
              </h1>
              <p className="mt-5 text-sm leading-6 text-slate-300 sm:text-base">
                Prompt Once. Build Everything. Preview Instantly. Deploy Anywhere.
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/10 p-4">
                  <p className="text-xs uppercase tracking-[0.25em] text-cyan-200/70">Preview</p>
                  <p className="mt-2 text-sm text-cyan-50">Instant previews before you ship.</p>
                </div>
                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4">
                  <p className="text-xs uppercase tracking-[0.25em] text-emerald-200/70">Deploy</p>
                  <p className="mt-2 text-sm text-emerald-50">Turn ideas into live applications.</p>
                </div>
              </div>
              <div className="mt-8 rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                <p className="text-sm font-medium text-white">How it works</p>
                <ul className="mt-4 space-y-3 text-sm text-slate-300">
                  <li>① Describe your app in plain language.</li>
                  <li>② AI generates and previews it instantly.</li>
                  <li>③ Deploy to Vercel with one click.</li>
                </ul>
              </div>
            </div>

            <div className="rounded-[2rem] border border-white/10 bg-slate-900/80 p-8 shadow-2xl shadow-black/30">
              <div className="mb-8 text-center">
                <h2 className="text-3xl font-semibold">
                  {isLoginMode ? "Welcome back" : "Create account"}
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  {isLoginMode
                    ? "Sign in to unlock the workspace."
                    : "Get started with Spark Deploy."}
                </p>
              </div>

              <form onSubmit={handleAuth} className="flex flex-col gap-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-300">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-white outline-none transition focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-300">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-white outline-none transition focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>

                {authError && (
                  <p className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {authError}
                  </p>
                )}
                {authSuccess && (
                  <p className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                    {authSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  className="mt-2 rounded-2xl bg-white px-5 py-3 font-semibold text-slate-950 transition hover:bg-slate-200"
                >
                  {isLoginMode ? "Sign In" : "Create Account"}
                </button>
              </form>

              <div className="mt-6 text-center">
                <button
                  onClick={() => { setIsLoginMode(!isLoginMode); setAuthError(""); setAuthSuccess(""); }}
                  className="text-sm text-slate-400 transition hover:text-white"
                >
                  {isLoginMode ? "Need an account? Create one" : "Already have an account? Sign in"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950 text-white">
      <header className="shrink-0 px-4 pt-4 pb-0 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-[2rem] border border-white/10 bg-white/5 px-6 py-4 shadow-xl shadow-black/20 backdrop-blur">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.35em] text-cyan-300/80">
                  Spark Deploy
                </p>
                <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Build What You Imagine</h1>
                <p className="mt-1 text-sm text-slate-400">From imagination to production, powered by AI.</p>
              </div>
              <div className="flex shrink-0 gap-3">
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Session</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{currentEmail}</p>
                  <button
                    onClick={handleLogout}
                    className="mt-2 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 transition hover:border-white/30 hover:text-white"
                  >
                    Sign out
                  </button>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Storage</p>
                  <p className={`mt-0.5 text-sm font-medium ${storageEnabled ? "text-emerald-300" : "text-amber-300"}`}>
                    {storageEnabled ? "Data Synced" : "Local-only"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-hidden px-4 py-4 sm:px-6 lg:px-8">
        <div className="mx-auto grid h-full max-w-7xl gap-4 lg:grid-cols-[0.95fr_1.05fr]">

          {/* LEFT COLUMN: Changed overflow-hidden to overflow-y-auto so the column itself can scroll gracefully */}
          <div className="flex flex-col gap-4 overflow-y-auto pb-4 pr-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">

            <section className="shrink-0 rounded-[2rem] border border-white/10 bg-white/5 p-6 shadow-xl shadow-black/20 backdrop-blur">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">Describe Your Vision</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Be specific. Spark Deploy generates a working preview so you can validate
                    before shipping to production.
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-100 hidden sm:inline-block">
                  Preview Before Launch
                </span>
              </div>

              <div className="mt-4 rounded-[1.5rem] border border-white/10 bg-slate-950/80 p-4">
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., Build a patient & doctor appointment portal where I can add data..."
                  className="h-28 w-full resize-none rounded-xl border border-white/5 bg-transparent p-1 text-sm leading-6 text-white outline-none placeholder:text-slate-500"
                />
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-2 text-xs text-slate-400">
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Gemini generates</span>
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">CodeSandbox previews</span>
                    <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Vercel deploys</span>
                  </div>
                  <button
                    onClick={handleGenerate}
                    disabled={loading || !prompt.trim()}
                    className="shrink-0 rounded-2xl bg-white px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    {loading ? "Generating..." : "Generate Preview"}
                  </button>
                </div>
                {generationError && (
                  <p className="mt-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {generationError}
                  </p>
                )}
              </div>
            </section>

            {previewUrl && !deployUrl && (
              <section className="shrink-0 rounded-[2rem] border border-sky-400/20 bg-sky-500/10 p-5 shadow-xl backdrop-blur">
                <h3 className="text-lg font-semibold text-white">Preview is ready</h3>
                <p className="mt-1 text-sm text-sky-100/70">
                  Looks good on the right? Deploy it to production now.
                </p>
                <button
                  onClick={handleDeploy}
                  disabled={deploying}
                  className="mt-4 w-full rounded-2xl bg-sky-500 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-sky-900"
                >
                  {deploying ? "Deploying to Vercel..." : "Deploy to Vercel"}
                </button>
                {deployError && (
                  <p className="mt-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {deployError}
                  </p>
                )}
              </section>
            )}

            {deployUrl && (
              <section className="shrink-0 rounded-[2rem] border border-emerald-400/20 bg-emerald-500/10 p-5 shadow-xl backdrop-blur">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-emerald-300/80">Live App</p>
                <h3 className="mt-1 text-lg font-semibold text-white">Deployed successfully</h3>
                <a
                  href={deployUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex break-all rounded-2xl border border-emerald-300/20 bg-slate-950/60 px-4 py-3 text-sm font-medium text-emerald-200 transition hover:border-emerald-200/40"
                >
                  {deployUrl}
                </a>
              </section>
            )}

            <section className="shrink-0 overflow-hidden rounded-[2rem] border border-white/10 bg-white/5 shadow-xl shadow-black/20 backdrop-blur">
              <button
                onClick={() => setHistoryOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition hover:bg-white/5"
                aria-expanded={historyOpen}
              >
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-semibold text-white">Recent Projects</h3>
                  {projects.length > 0 && (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs text-slate-400">
                      {projects.length}
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      storageEnabled
                        ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-300"
                        : "border-amber-400/20 bg-amber-500/10 text-amber-300"
                    }`}
                  >
                    {storageEnabled ? "Synced" : "Local"}
                  </span>
                </div>

                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${historyOpen ? "rotate-180" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {historyOpen && (
                <div className="border-t border-white/10">
                  {/* Removed max-h-72 so it can fully expand within the newly scrollable left column */}
                  <div className="px-4 py-4">
                    {projectsLoading ? (
                      <div className="space-y-3">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <div key={i} className="h-16 animate-pulse rounded-2xl border border-white/10 bg-slate-900/70" />
                        ))}
                      </div>
                    ) : projects.length > 0 ? (
                      <div className="space-y-4">
                        {projects.map((project) => (
                          <article
                            key={project.id}
                            className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 transition hover:border-cyan-400/20"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-white break-words">
                                  {truncatePrompt(project.prompt)}
                                </p>
                                <p className="mt-1 text-xs text-slate-400">
                                  {formatProjectTimestamp(project.created_at)}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                                  project.status === "deployed"
                                    ? "bg-emerald-500/10 text-emerald-200"
                                    : "bg-cyan-500/10 text-cyan-200"
                                }`}
                              >
                                {statusLabel(project.status)}
                              </span>
                            </div>
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                              {project.preview_url && (
                                <a
                                  href={project.preview_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/10 hover:text-white"
                                >
                                  Open Preview
                                </a>
                              )}
                              {project.deploy_url ? (
                                <a
                                  href={project.deploy_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200 transition hover:bg-emerald-500/20 hover:text-emerald-100"
                                >
                                  Open Live App
                                </a>
                              ) : (
                                <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">
                                  Awaiting Deployment
                                </span>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-2xl border border-dashed border-white/15 bg-slate-950/50 p-4 text-sm text-slate-400">
                        No saved projects yet. Generate your first preview and it will appear here.
                      </p>
                    )}

                    {projectsError && (
                      <p className="mt-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                        {projectsError}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN */}
          <div className="h-full">
            <section className="flex h-full flex-col overflow-hidden rounded-[2rem] border border-white/10 bg-slate-900/90 shadow-2xl shadow-black/30">
              <div className="shrink-0 flex items-center gap-3 border-b border-white/10 bg-slate-950/80 px-4 py-3">
                <div className="flex gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-rose-500" />
                  <span className="h-3 w-3 rounded-full bg-amber-400" />
                  <span className="h-3 w-3 rounded-full bg-emerald-400" />
                </div>
                <div className="flex-1 rounded-xl border border-white/10 bg-slate-900/90 px-4 py-1.5 text-center text-xs font-medium tracking-[0.2em] text-slate-400">
                  {previewUrl ? "LIVE PREVIEW" : "PREVIEW"}
                </div>
              </div>

              <div className="relative flex-1 bg-slate-950">
                {!previewUrl && !loading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                    <div className="rounded-full border border-white/10 bg-white/5 p-4">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <p className="text-lg font-semibold text-white">Your preview will appear here</p>
                    <p className="max-w-xs text-sm leading-6 text-slate-400">
                      Describe your app and click Generate Preview to see it live.
                    </p>
                  </div>
                )}

                {loading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950 text-center">
                    <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-500 border-t-transparent" />
                    <div>
                      <p className="text-base font-semibold text-white">Generating your app…</p>
                      <p className="mt-1 text-sm text-slate-400">Gemini is writing the code now.</p>
                    </div>
                  </div>
                )}

                {previewUrl && (
                  <iframe
                    src={previewUrl}
                    className="h-full w-full border-none bg-white"
                    title="App Preview"
                  />
                )}
              </div>
            </section>
          </div>

        </div>
      </div>
    </div>
  );
}





// "use client";

// import { FormEvent, useEffect, useState } from "react";
// import {
//   clearStoredAuthSession,
//   isStoredAuthSessionExpired,
//   loadStoredAuthSession,
//   saveStoredAuthSession,
// } from "@/lib/auth-session";
// import type { SupabaseAuthSession } from "@/lib/supabase-auth-types";

// type ProjectSummary = {
//   id: string;
//   prompt: string;
//   preview_url: string | null;
//   deploy_url: string | null;
//   status: "generated" | "deployed";
//   created_at: string;
// };

// type ProjectHistoryResponse = {
//   projects: ProjectSummary[];
//   storageEnabled: boolean;
// };

// async function fetchProjectHistory(email: string) {
//   const response = await fetch(
//     `/api/projects?email=${encodeURIComponent(email)}`
//   );
//   if (!response.ok) throw new Error("Unable to load project history");
//   return (await response.json()) as ProjectHistoryResponse;
// }

// async function loginWithSupabase(email: string, password: string) {
//   const response = await fetch("/api/auth/login", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ email, password }),
//   });
//   const data = (await response.json()) as {
//     error?: string;
//     session?: SupabaseAuthSession;
//   };
//   if (!response.ok || !data.session)
//     throw new Error(data.error || "Unable to log in right now.");
//   return data.session;
// }

// async function signUpWithSupabase(email: string, password: string) {
//   const response = await fetch("/api/auth/signup", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ email, password }),
//   });
//   const data = (await response.json()) as { error?: string };
//   if (!response.ok)
//     throw new Error(data.error || "Unable to create your account right now.");
// }

// async function refreshSupabaseSession(refreshToken: string) {
//   const response = await fetch("/api/auth/refresh", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ refreshToken }),
//   });
//   const data = (await response.json()) as {
//     error?: string;
//     session?: SupabaseAuthSession;
//   };
//   if (!response.ok || !data.session)
//     throw new Error(data.error || "Unable to refresh your session.");
//   return data.session;
// }

// function formatProjectTimestamp(value: string) {
//   return new Intl.DateTimeFormat("en-US", {
//     month: "short",
//     day: "numeric",
//     hour: "numeric",
//     minute: "2-digit",
//   }).format(new Date(value));
// }

// function truncatePrompt(prompt: string, maxLength = 80) {
//   const cleaned = prompt.trim().replace(/\s+/g, " ");
//   if (cleaned.length <= maxLength) return cleaned;
//   return `${cleaned.slice(0, maxLength - 1).trimEnd()}...`;
// }

// function statusLabel(status: ProjectSummary["status"]) {
//   return status === "deployed" ? "Deployed" : "Saved";
// }

// export default function Home() {
//   const [session, setSession] = useState<SupabaseAuthSession | null>(null);
//   const [authReady, setAuthReady] = useState(false);
//   const [isLoginMode, setIsLoginMode] = useState(true);
//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [authError, setAuthError] = useState("");
//   const [authSuccess, setAuthSuccess] = useState("");

//   const [prompt, setPrompt] = useState("");
//   const [loading, setLoading] = useState(false);
//   const [generationError, setGenerationError] = useState("");

//   const [previewUrl, setPreviewUrl] = useState("");
//   const [generatedCode, setGeneratedCode] = useState("");
//   const [projectId, setProjectId] = useState<string | null>(null);

//   const [deployUrl, setDeployUrl] = useState("");
//   const [deployError, setDeployError] = useState("");
//   const [deploying, setDeploying] = useState(false);

//   const [projects, setProjects] = useState<ProjectSummary[]>([]);
//   const [projectsLoading, setProjectsLoading] = useState(false);
//   const [projectsError, setProjectsError] = useState("");
//   const [storageEnabled, setStorageEnabled] = useState(false);

//   const isLoggedIn = Boolean(session);
//   const currentEmail = session?.user.email?.trim() || email.trim();

//   const clearWorkspaceState = () => {
//     setPrompt("");
//     setLoading(false);
//     setGenerationError("");
//     setPreviewUrl("");
//     setGeneratedCode("");
//     setProjectId(null);
//     setDeployUrl("");
//     setDeployError("");
//     setDeploying(false);
//     setProjects([]);
//     setProjectsLoading(false);
//     setProjectsError("");
//     setStorageEnabled(false);
//   };

//   const loadProjects = async (addr: string) => {
//     if (!addr) return;
//     try {
//       const data = await fetchProjectHistory(addr);
//       setProjects(data.projects);
//       setStorageEnabled(data.storageEnabled);
//       setProjectsError("");
//     } catch {
//       setProjects([]);
//       setStorageEnabled(false);
//       setProjectsError("Cloud project history is unavailable right now.");
//     }
//   };

//   useEffect(() => {
//     let active = true;
//     const restore = async () => {
//       const stored = loadStoredAuthSession();
//       if (!stored) { if (active) setAuthReady(true); return; }
//       try {
//         const next = isStoredAuthSessionExpired(stored)
//           ? await refreshSupabaseSession(stored.refresh_token)
//           : stored;
//         if (!active) return;
//         saveStoredAuthSession(next);
//         setSession(next);
//         setEmail(next.user.email ?? "");
//       } catch {
//         clearStoredAuthSession();
//         if (active) { setSession(null); setEmail(""); }
//       } finally {
//         if (active) setAuthReady(true);
//       }
//     };
//     restore();
//     return () => { active = false; };
//   }, []);

//   useEffect(() => {
//     if (!isLoggedIn || !currentEmail) return;
//     let active = true;
//     const run = async () => {
//       setProjectsLoading(true);
//       try {
//         const data = await fetchProjectHistory(currentEmail);
//         if (!active) return;
//         setProjects(data.projects);
//         setStorageEnabled(data.storageEnabled);
//         setProjectsError("");
//       } catch {
//         if (!active) return;
//         setProjects([]);
//         setStorageEnabled(false);
//         setProjectsError("Cloud project history is unavailable right now.");
//       } finally {
//         if (active) setProjectsLoading(false);
//       }
//     };
//     run();
//     return () => { active = false; };
//   }, [currentEmail, isLoggedIn]);

//   const handleAuth = async (e: FormEvent<HTMLFormElement>) => {
//     e.preventDefault();
//     setAuthError("");
//     setAuthSuccess("");
//     const trimmedEmail = email.trim();
//     if (!trimmedEmail || !password.trim()) {
//       setAuthError("Email and password are required.");
//       return;
//     }
//     try {
//       if (isLoginMode) {
//         const next = await loginWithSupabase(trimmedEmail, password);
//         saveStoredAuthSession(next);
//         setSession(next);
//         setEmail(next.user.email ?? trimmedEmail);
//         setPassword("");
//         clearWorkspaceState();
//         return;
//       }
//       await signUpWithSupabase(trimmedEmail, password);
//       setAuthSuccess("Account created successfully. Please sign in.");
//       setIsLoginMode(true);
//       setPassword("");
//     } catch (err) {
//       setAuthError(err instanceof Error ? err.message : "Something went wrong.");
//     }
//   };

//   const handleLogout = () => {
//     clearStoredAuthSession();
//     setSession(null);
//     setEmail("");
//     setPassword("");
//     setIsLoginMode(true);
//     setAuthError("");
//     setAuthSuccess("");
//     clearWorkspaceState();
//   };

//   const handleGenerate = async () => {
//     const trimmedPrompt = prompt.trim();
//     if (!trimmedPrompt) { setGenerationError("Please describe the app you want to build."); return; }
//     if (!isLoggedIn || !currentEmail) { setGenerationError("Please sign in before generating."); return; }
//     setLoading(true);
//     setGenerationError("");
//     setPreviewUrl("");
//     setDeployUrl("");
//     setDeployError("");
//     setGeneratedCode("");
//     setProjectId(null);
//     try {
//       const res = await fetch("/api/generate", {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ prompt: trimmedPrompt, email: currentEmail }),
//       });
//       const data = await res.json();
//       if (!res.ok) throw new Error(data.error || "Something went wrong generating the app.");
//       if (data.previewUrl && data.code) {
//         setPreviewUrl(data.previewUrl);
//         setGeneratedCode(data.code);
//         setProjectId(data.projectId ?? null);
//         await loadProjects(currentEmail);
//       } else {
//         throw new Error("The generator returned an incomplete response.");
//       }
//     } catch (err) {
//       setGenerationError(err instanceof Error ? err.message : "Network error.");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleDeploy = async () => {
//     if (!generatedCode) { setDeployError("Generate a preview before deploying."); return; }
//     setDeploying(true);
//     setDeployError("");
//     try {
//       const res = await fetch("/api/deploy", {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ code: generatedCode, projectId }),
//       });
//       const data = await res.json();
//       if (!res.ok || data.error) throw new Error(data.error || "Failed to deploy.");
//       if (data.url) {
//         setDeployUrl(data.url);
//         if (currentEmail) await loadProjects(currentEmail);
//       } else {
//         throw new Error("Deployment completed without a URL.");
//       }
//     } catch (err) {
//       setDeployError(err instanceof Error ? err.message : "Failed to connect to deployment server.");
//     } finally {
//       setDeploying(false);
//     }
//   };

//   if (!authReady) {
//     return (
//       <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center px-4">
//         <div className="rounded-[2rem] border border-white/5 bg-white/5 px-6 py-5 text-sm font-medium shadow-2xl backdrop-blur-xl">
//           <div className="flex items-center gap-3">
//             <div className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
//             Checking your session...
//           </div>
//         </div>
//       </div>
//     );
//   }

//   // ── Login / Sign-up page ────────────────────────────────────────────────────
//   if (!session) {
//     return (
//       <div className="min-h-screen bg-slate-950 text-slate-200 selection:bg-cyan-500/30">
//         <div className="mx-auto flex min-h-screen max-w-7xl items-center px-4 py-10 sm:px-6 lg:px-8">
//           <div className="grid w-full gap-8 lg:grid-cols-[1.05fr_0.95fr]">
//             <div className="rounded-[2.5rem] border border-white/5 bg-slate-900/40 p-10 shadow-2xl backdrop-blur-3xl">
//               <p className="text-xs font-extrabold uppercase tracking-[0.3em] text-cyan-400">
//                 Spark Deploy
//               </p>
//               <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
//                 From Prompt to <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">Production</span>
//               </h1>
//               <p className="mt-6 text-base leading-relaxed text-slate-400">
//                 Prompt Once. Build Everything. Preview Instantly. Deploy Anywhere.
//               </p>
//               <div className="mt-10 grid gap-4 sm:grid-cols-2">
//                 <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-5 transition hover:bg-cyan-500/10">
//                   <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-400">Preview</p>
//                   <p className="mt-2 text-sm text-cyan-100/80">Instant previews before you ship.</p>
//                 </div>
//                 <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 transition hover:bg-emerald-500/10">
//                   <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400">Deploy</p>
//                   <p className="mt-2 text-sm text-emerald-100/80">Turn ideas into live applications.</p>
//                 </div>
//               </div>
//             </div>

//             <div className="rounded-[2.5rem] border border-white/5 bg-slate-900/80 p-10 shadow-2xl shadow-black/50 backdrop-blur-2xl">
//               <div className="mb-10 text-center">
//                 <h2 className="text-3xl font-extrabold text-white">
//                   {isLoginMode ? "Welcome back" : "Create account"}
//                 </h2>
//                 <p className="mt-3 text-sm text-slate-400">
//                   {isLoginMode
//                     ? "Sign in to unlock the workspace."
//                     : "Get started with Spark Deploy."}
//                 </p>
//               </div>

//               <form onSubmit={handleAuth} className="flex flex-col gap-5">
//                 <div>
//                   <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">Email</label>
//                   <input
//                     type="email"
//                     value={email}
//                     onChange={(e) => setEmail(e.target.value)}
//                     placeholder="you@example.com"
//                     className="w-full rounded-2xl border border-white/5 bg-slate-950/50 px-5 py-4 text-sm text-white outline-none transition focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20"
//                   />
//                 </div>
//                 <div>
//                   <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">Password</label>
//                   <input
//                     type="password"
//                     value={password}
//                     onChange={(e) => setPassword(e.target.value)}
//                     placeholder="Enter password"
//                     className="w-full rounded-2xl border border-white/5 bg-slate-950/50 px-5 py-4 text-sm text-white outline-none transition focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20"
//                   />
//                 </div>

//                 {authError && (
//                   <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">
//                     {authError}
//                   </p>
//                 )}
//                 {authSuccess && (
//                   <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">
//                     {authSuccess}
//                   </p>
//                 )}

//                 <button
//                   type="submit"
//                   className="mt-2 rounded-2xl bg-white px-5 py-4 text-sm font-bold text-slate-950 transition hover:bg-slate-200 hover:shadow-[0_0_20px_rgba(255,255,255,0.3)]"
//                 >
//                   {isLoginMode ? "Sign In" : "Create Account"}
//                 </button>
//               </form>

//               <div className="mt-8 text-center">
//                 <button
//                   onClick={() => { setIsLoginMode(!isLoginMode); setAuthError(""); setAuthSuccess(""); }}
//                   className="text-sm font-medium text-slate-400 transition hover:text-white"
//                 >
//                   {isLoginMode ? "Need an account? Create one" : "Already have an account? Sign in"}
//                 </button>
//               </div>
//             </div>
//           </div>
//         </div>
//       </div>
//     );
//   }

//   // Boolean determining if the canvas should be visible
//   const showCanvas = loading || previewUrl;

//   // ── Main Workspace ─────────────
//   return (
//     <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-200 font-sans selection:bg-cyan-500/30">
      
//       {/* ── LEFT SIDEBAR ── */}
//       <aside className="hidden md:flex w-[320px] shrink-0 flex-col border-r border-white/5 bg-slate-900/30 backdrop-blur-2xl shadow-xl z-20">
        
//         <div className="flex shrink-0 flex-col gap-4 border-b border-white/5 p-6">
//           <div className="flex items-center justify-between">
//              <p className="text-[11px] font-extrabold uppercase tracking-[0.25em] bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">Spark Deploy</p>
//              <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest shadow-sm ${storageEnabled ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-amber-500/10 text-amber-400 border border-amber-500/20"}`}>
//                {storageEnabled ? "Synced" : "Local"}
//              </span>
//           </div>
//           <div className="flex items-center justify-between rounded-xl border border-white/5 bg-slate-950/40 p-2 shadow-inner">
//             <span className="text-xs font-medium text-slate-300 truncate px-2" title={currentEmail}>{currentEmail}</span>
//             <button
//               onClick={handleLogout}
//               className="shrink-0 rounded-lg bg-white/5 px-3 py-1.5 text-[10px] font-bold tracking-wide text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
//             >
//               Sign Out
//             </button>
//           </div>
//         </div>

//         <div className="flex-1 overflow-y-auto p-5 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">
//           <h2 className="mb-4 text-[11px] font-bold uppercase tracking-widest text-slate-500">Recent Projects</h2>
          
//           <div className="flex flex-col gap-3">
//             {projectsLoading ? (
//               Array.from({ length: 4 }).map((_, i) => (
//                 <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/5" />
//               ))
//             ) : projects.length > 0 ? (
//               projects.map((project) => (
//                 <article
//                   key={project.id}
//                   className="group flex flex-col rounded-2xl border border-white/5 bg-slate-950/40 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-500/30 hover:bg-slate-900/80 hover:shadow-lg hover:shadow-cyan-500/10"
//                 >
//                   <p className="text-[13px] font-medium text-slate-200 leading-relaxed line-clamp-2">
//                     {truncatePrompt(project.prompt, 60)}
//                   </p>
                  
//                   <div className="mt-3 flex items-center justify-between">
//                     <span className="text-[10px] font-medium text-slate-500">
//                       {formatProjectTimestamp(project.created_at)}
//                     </span>
//                     <span
//                       className={`shrink-0 rounded-md px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ${
//                         project.status === "deployed"
//                           ? "bg-emerald-500/10 text-emerald-400"
//                           : "bg-cyan-500/10 text-cyan-400"
//                       }`}
//                     >
//                       {statusLabel(project.status)}
//                     </span>
//                   </div>

//                   <div className="mt-4 flex gap-2">
//                     {project.preview_url && (
//                       <a
//                         href={project.preview_url}
//                         target="_blank"
//                         rel="noreferrer"
//                         className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
//                       >
//                         Preview
//                       </a>
//                     )}
//                     {project.deploy_url && (
//                       <a
//                         href={project.deploy_url}
//                         target="_blank"
//                         rel="noreferrer"
//                         className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 hover:text-emerald-100"
//                       >
//                         Live App
//                       </a>
//                     )}
//                   </div>
//                 </article>
//               ))
//             ) : (
//               <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-white/10 p-6 text-center">
//                 <span className="text-2xl mb-2 opacity-50">✨</span>
//                 <p className="text-xs text-slate-400">No saved projects yet. Generate your first app!</p>
//               </div>
//             )}
            
//             {projectsError && (
//               <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-200">
//                 {projectsError}
//               </p>
//             )}
//           </div>
//         </div>
//       </aside>

//       {/* ── MAIN CONTENT ── */}
//       <main className="flex flex-1 flex-col overflow-hidden relative z-10 bg-[#020617]">
        
//         {/* Background Ambient Glow */}
//         <div className="absolute top-0 left-1/2 -z-10 h-[300px] w-[600px] -translate-x-1/2 rounded-full bg-cyan-500/10 blur-[120px] pointer-events-none"></div>

//         {/* ── COMMAND CENTER ── 
//             When canvas is hidden, it centers vertically. When canvas shows, it sticks to the top.
//         */}
//         <div 
//           className={`flex flex-col px-6 lg:px-12 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
//             !showCanvas 
//               ? "flex-1 justify-center bg-transparent" 
//               : "shrink-0 justify-start border-b border-white/5 bg-slate-900/30 py-8 backdrop-blur-xl"
//           }`}
//         >
//           <div className="mx-auto w-full max-w-4xl">
            
//             <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
//               <div>
//                 <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
//                   Build What You <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">Imagine</span>
//                 </h1>
//                 <p className="mt-2 text-sm text-slate-400 font-medium tracking-wide">From imagination to production, powered by AI.</p>
//               </div>
//               <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs font-bold text-cyan-300 shadow-[0_0_20px_-5px_rgba(6,182,212,0.4)] backdrop-blur-md">
//                 <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
//                 Preview Before Launch
//               </span>
//             </div>

//             <div className="mb-4">
//               <h2 className="text-[13px] font-bold uppercase tracking-widest text-slate-300">Describe Your Vision</h2>
//               <p className="mt-1 text-sm text-slate-400">
//                 Be specific. Spark Deploy generates a working preview so you can validate before shipping to production.
//               </p>
//             </div>
            
//             {/* Premium Prompt Box */}
//             <div className="group relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-950/60 shadow-2xl transition-all duration-300 focus-within:border-cyan-500/50 focus-within:ring-4 focus-within:ring-cyan-500/10">
//               <textarea
//                 value={prompt}
//                 onChange={(e) => setPrompt(e.target.value)}
//                 placeholder="e.g., Build a beautiful dashboard for a clinic where patients can book appointments..."
//                 className="w-full resize-none bg-transparent px-6 py-5 text-sm leading-relaxed text-white outline-none placeholder:text-slate-600"
//                 rows={3}
//               />
//               <div className="flex items-center justify-between border-t border-white/5 bg-slate-900/50 px-5 py-3">
//                 <div className="flex items-center gap-4 text-[11px] font-bold uppercase tracking-widest text-slate-500">

//                   <span></span>
//                 </div>
//                 <button
//                   onClick={handleGenerate}
//                   disabled={loading || !prompt.trim()}
//                   className="relative overflow-hidden rounded-xl bg-white px-8 py-2.5 text-sm font-bold text-slate-950 shadow-[0_0_20px_-5px_rgba(255,255,255,0.5)] transition-all hover:bg-slate-200 hover:shadow-[0_0_25px_-5px_rgba(255,255,255,0.7)] hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none"
//                 >
//                   {loading ? "Generating Code..." : "Generate Preview"}
//                 </button>
//               </div>
//             </div>

//             {generationError && (
//               <p className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-5 py-3 text-sm font-medium text-rose-300 backdrop-blur-md">
//                 {generationError}
//               </p>
//             )}

//             {/* Deploy Action Bar */}
//             {(previewUrl || deployUrl) && (
//               <div className="mt-6 flex items-center justify-between overflow-hidden rounded-2xl border border-white/10 bg-slate-900/80 shadow-2xl backdrop-blur-xl">
//                 <div className="flex-1 px-6 py-4">
//                   <p className="text-sm font-bold text-white">
//                     {deployUrl ? "Production deployment successful" : "Preview is ready for deployment"}
//                   </p>
//                   {deployUrl ? (
//                     <a href={deployUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-medium text-emerald-400 hover:text-emerald-300 hover:underline">
//                       {deployUrl}
//                     </a>
//                   ) : (
//                     <p className="mt-1 text-xs text-slate-400 font-medium">If the preview looks good, click deploy.</p>
//                   )}
//                 </div>
                
//                 <div className="shrink-0 bg-white/5 px-6 py-4 border-l border-white/5 h-full flex items-center">
//                   {!deployUrl ? (
//                     <button
//                       onClick={handleDeploy}
//                       disabled={deploying}
//                       className="rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-bold text-white shadow-[0_0_20px_-5px_rgba(14,165,233,0.5)] transition-all hover:bg-sky-400 hover:shadow-[0_0_25px_-5px_rgba(14,165,233,0.7)] hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none"
//                     >
//                       {deploying ? "Deploying..." : "Deploy"}
//                     </button>
//                   ) : (
//                     <span className="flex items-center gap-2.5 text-sm font-bold tracking-wide text-emerald-400">
//                       <span className="relative flex h-3 w-3">
//                         <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
//                         <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
//                       </span>
//                       LIVE APP
//                     </span>
//                   )}
//                 </div>
//               </div>
//             )}
            
//             {deployError && (
//               <p className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-5 py-3 text-sm font-medium text-rose-300 backdrop-blur-md">
//                 {deployError}
//               </p>
//             )}
//           </div>
//         </div>

//         {/* ── CANVAS CONTAINER (Only renders when generating or previewing) ── */}
//         {showCanvas && (
//           <div className="flex-1 p-6 lg:px-12 pb-8 overflow-hidden relative animate-in fade-in slide-in-from-bottom-8 duration-700">
//             {/* Subtle background glow for the canvas */}
//             <div className="absolute left-1/2 top-1/2 -z-10 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/5 blur-[120px] pointer-events-none"></div>

//             <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border border-white/10 bg-slate-950/80 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl transition-all duration-500">
              
//               {/* Fake MacOS Browser Toolbar */}
//               <div className="flex shrink-0 items-center justify-between border-b border-white/5 bg-slate-900/80 px-6 py-3.5 backdrop-blur-md">
//                 <div className="flex gap-2">
//                   <div className="h-3.5 w-3.5 rounded-full bg-[#FF5F56] shadow-sm border border-black/10" />
//                   <div className="h-3.5 w-3.5 rounded-full bg-[#FFBD2E] shadow-sm border border-black/10" />
//                   <div className="h-3.5 w-3.5 rounded-full bg-[#27C93F] shadow-sm border border-black/10" />
//                 </div>
//                 <div className="flex-1 px-4">
//                   <div className="mx-auto flex max-w-sm items-center justify-center rounded-lg bg-black/40 px-4 py-1.5 text-[10px] font-bold tracking-widest text-slate-400 shadow-inner">
//                     {previewUrl ? "LIVE PREVIEW ENVIRONMENT" : "PREPARING PREVIEW"}
//                   </div>
//                 </div>
//                 <div className="w-12"></div> {/* Spacer for symmetry */}
//               </div>

//               {/* Iframe Viewport */}
//               <div className="relative flex-1 bg-white">
//                 {loading && (
//                   <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#050B14] text-center">
//                     <div className="relative mb-8">
//                       <div className="absolute inset-0 animate-ping rounded-full border-2 border-cyan-500 opacity-20"></div>
//                       <div className="h-16 w-16 animate-spin rounded-full border-4 border-cyan-500 border-t-transparent shadow-[0_0_25px_rgba(6,182,212,0.5)]"></div>
//                     </div>
//                     <h3 className="text-xl font-bold text-white tracking-wide animate-pulse">Synthesizing Code...</h3>
//                     <p className="mt-2 text-sm font-medium text-slate-400">Booting preview environment.</p>
//                   </div>
//                 )}

//                 {previewUrl && (
//                   <iframe
//                     src={previewUrl}
//                     className="h-full w-full border-none"
//                     title="App Preview"
//                     sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
//                   />
//                 )}
//               </div>
//             </div>
//           </div>
//         )}

//       </main>
//     </div>
//   );
// }