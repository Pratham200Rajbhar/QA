/**
 * Shared API client for all backend calls.
 * All fetch() calls in this app must go through this module — no ad hoc fetch() in components.
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  searchParams?: Record<string, string | number | boolean | undefined | null>;
};

class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: string
  ) {
    super(detail);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, searchParams } = options;

  let url = `${BASE_URL}${path}`;
  if (searchParams) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    }
    const qs = params.toString();
    if (qs) url = `${url}?${qs}`;
  }

  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    // Next.js App Router: don't cache API responses by default (data changes frequently)
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const json = await res.json();
      detail = json.detail ?? detail;
    } catch {
      // ignore parse error
    }
    throw new ApiError(res.status, detail);
  }

  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Typed API surface
// ---------------------------------------------------------------------------

export type Project = {
  id: number;
  clarity_project_id: string;
  name: string;
  is_active: boolean;
  ingestion_status: "healthy" | "degraded" | "failing";
  last_successful_ingest_at: string | null;
  created_at: string;
  updated_at: string;
  requests_used_today: number;
  requests_remaining_today: number;
  next_run_at: string | null;
  open_issue_count: number;
};

export type ProjectCreate = {
  clarity_project_id: string;
  name: string;
  clarity_token: string;
};

export type Issue = {
  id: number;
  project_id: number;
  page_url: string;
  issue_type: string;
  rage_click_rate: number;
  dead_click_rate: number;
  script_error_rate: number;
  quickback_rate: number;
  session_count: number;
  severity_score: number;
  severity: "low" | "medium" | "high";
  scoring_version: string;
  status: "open" | "investigating" | "resolved" | "ignored";
  first_seen: string;
  last_seen: string;
  created_at: string;
  updated_at: string;
};

export type Suggestion = {
  id: number;
  issue_id: number;
  root_cause: string | null;
  fix_suggestion: string | null;
  status: "pending" | "completed" | "failed";
  failure_reason: string | null;
  generated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StatusHistoryEntry = {
  id: number;
  from_status: string | null;
  to_status: string;
  transitioned_at: string;
  note: string | null;
};

export type IssueDetail = Issue & {
  suggestion: Suggestion | null;
  status_history: StatusHistoryEntry[];
};

export type PaginatedResponse<T> = {
  items: T[];
  total: number | null;
  limit: number;
  offset: number;
  has_more: boolean;
};

export type IssueFilters = {
  project_id?: number;
  severity?: "low" | "medium" | "high";
  status?: "open" | "investigating" | "resolved" | "ignored";
  since?: string;
  until?: string;
  limit?: number;
  offset?: number;
};

// Projects
export const api = {
  projects: {
    list: () => request<Project[]>("/projects"),
    create: (data: ProjectCreate) =>
      request<Project>("/projects", { method: "POST", body: data }),
    patch: (id: number, data: Partial<{ name: string; is_active: boolean }>) =>
      request<Project>(`/projects/${id}`, { method: "PATCH", body: data }),
    status: (id: number) =>
      request<{
        project_id: number;
        ingestion_status: string;
        last_successful_ingest_at: string | null;
        requests_used_today: number;
        requests_remaining_today: number;
        next_run_at: string | null;
        consecutive_failures: number;
        last_run_at: string | null;
        last_run_status: string | null;
      }>(`/projects/${id}/status`),
  },
  issues: {
    list: (filters: IssueFilters) =>
      request<PaginatedResponse<Issue>>("/issues", { searchParams: filters }),
    get: (id: number) => request<IssueDetail>(`/issues/${id}`),
    patch: (id: number, data: { status: string; note?: string }) =>
      request<Issue>(`/issues/${id}`, { method: "PATCH", body: data }),
    regenerateSuggestion: (id: number) =>
      request<Suggestion>(`/issues/${id}/suggestion/regenerate`, { method: "POST" }),
  },
};

export { ApiError };
