# Build prompt for Claude Code

Copy everything below into Claude Code to scaffold the project.

---

## Prompt

Build a production-grade QA monitoring SaaS called **Clarity QA Dashboard**. It pulls behavioral analytics from Microsoft Clarity across multiple projects, accumulates history in Postgres (since Clarity only retains 3 days), scores friction into prioritized issues, and auto-generates root-cause/fix suggestions via Gemini for medium/high severity issues. Ingestion is **fully automated on a background scheduler** — there is no manual "fetch" trigger anywhere in the product.

### Repo structure — monorepo, single command to run everything

Set this up as an **npm workspaces monorepo** so that `npm run dev` from the root starts both the FastAPI backend and the Next.js frontend concurrently (use `concurrently` in the root package.json).

```
/
├── package.json                 # root workspace config + "dev" script (concurrently)
├── apps/
│   ├── api/                     # FastAPI backend (Python)
│   │   ├── app/
│   │   │   ├── main.py
│   │   │   ├── models/          # SQLAlchemy models per table below
│   │   │   ├── schemas/         # Pydantic schemas
│   │   │   ├── routers/         # projects.py, issues.py
│   │   │   ├── services/        # clarity_client.py, scoring.py, gemini_client.py, scheduler.py, budget_planner.py
│   │   │   ├── db.py
│   │   │   └── config.py
│   │   ├── alembic/              # migrations
│   │   ├── requirements.txt
│   │   └── pyproject.toml
│   └── web/                     # Next.js frontend (App Router, TypeScript)
│       ├── app/
│       ├── components/
│       ├── lib/
│       └── package.json
└── README.md
```

The root `package.json` "dev" script should run the FastAPI app (via `uvicorn app.main:app --reload`, using a Python venv inside `apps/api`) and the Next.js dev server together, with clear labeled log output for each.

### Backend — FastAPI

**Database (Postgres, SQLAlchemy + Alembic migrations):**
- `projects` — Clarity project id, encrypted token (app-level encryption, not plaintext), name, `is_active`, `ingestion_status` (healthy/degraded/failing), `last_successful_ingest_at`
- `project_ingestion_schedule` — `project_id`, `next_run_at`, `requests_used_today`, `requests_remaining_today`, `last_reset_at`, `priority_score`
- `ingestion_runs` — `project_id`, `scheduled_at`, `started_at`, `completed_at`, `status`, `requests_used`, `error_message` (source of truth for idempotency/audit)
- `raw_snapshots` — raw Clarity API responses, linked to `ingestion_run_id`, includes `dimension_combo`, `num_of_days`, `fetched_at`, `http_status`
- `issues` — normalized/deduplicated per project+URL+issue_type (`dedup_key`), severity score (0-100), `scoring_version`, status, normalized signal rates (rage/dead-click/script-error/quickback), first_seen, last_seen
- `issue_status_history` — status transitions with timestamp
- `issue_suggestions` — Gemini root cause + fix, linked to `issues`, `status` (pending/failed/completed), cached by issue fingerprint
- `scoring_config` — versioned weights/thresholds (`version`, `weights_json`, `thresholds_json`, `effective_from`)
- `scheduler_heartbeats` — last-tick timestamp for monitoring

**Automated ingestion (core requirement — no manual triggers):**
- A background scheduler (APScheduler) runs continuously as part of the FastAPI app lifespan (or a separate worker process started by the same `npm run dev` — your choice, but it must start automatically, never via an API call).
- Request-budget planner: each project gets max 10 Clarity requests/day, allocated adaptively — weighted by recent traffic and recent issue severity (`priority_score`), with a fixed eager "bootstrap" schedule for new projects (first few days) before enough history exists to compute priority. Never exceed the 10/day cap regardless of activity spikes.
- On each scheduled run: call Clarity's `project-live-insights` API (`numOfDays` ∈ {1,2,3}, up to 3 dimensions via `dimension1/2/3`, Bearer token per project) → store raw snapshot → normalize/dedupe into `issues` → score → if medium/high, queue a Gemini suggestion job.
- Retry with backoff on transient failures; after N consecutive failures, set `ingestion_status = failing` on the project.
- Idempotent: use `ingestion_runs` to determine what's already run today, so a process restart never double-spends the budget.
- Track a scheduler heartbeat.

**Severity scoring (rule-based, deterministic — no AI here):**
- Normalize rage-click rate, dead-click rate, script-error rate, quickback rate against session volume per page.
- Weight script errors and rage clicks heaviest (breakage signals) vs. dead clicks/quickback (annoyance signals).
- Combine into 0–100 score, map to Low/Medium/High via `scoring_config` thresholds.
- Store the `scoring_version` on every issue.

**Gemini suggestion pipeline:**
- Auto-triggered by the ingestion pipeline for medium/high severity issues only (no manual click required).
- Cache by issue fingerprint to avoid redundant calls.
- Track `pending/failed/completed` state with retry/backoff.

**API endpoints (read-oriented — no `/ingest` endpoint exposed publicly):**
- `POST /projects` — register project + token, auto-enrolls in scheduler
- `GET /projects` — list with ingestion health summary
- `GET /projects/{id}/status` — last run, next run, requests used today, consecutive failures
- `PATCH /projects/{id}` — update (e.g. pause via `is_active`)
- `GET /issues` — **paginated** (`limit` + `cursor`/`offset`), filterable by project, severity, status, date range; default filter = open issues, last 7 days, sorted by severity then recency
- `GET /issues/{id}` — detail + suggestion
- `PATCH /issues/{id}` — update status, logs to `issue_status_history`
- `POST /issues/{id}/suggestion/regenerate` — the one manual, user-facing AI action

Use Pydantic v2 schemas, dependency-injected DB sessions, proper error handling (never leak raw exceptions), and structured logging correlated by `ingestion_run_id`.

### Frontend — Next.js (App Router, TypeScript)

**Design requirements — read carefully:**
- **Light theme only.** Clean white/light-gray surfaces, no dark mode toggle needed for v1.
- **Modern, clean SaaS look — not flashy.** Think Linear, Vercel dashboard, or Retool: plenty of whitespace, subtle 1px borders, minimal shadows, restrained color use (color only for severity/status semantics — red/amber/green — never decorative gradients or glow effects).
- Use a simple, consistent type scale and a neutral sans-serif font stack. No illustrations, no marketing-style hero sections — this is an internal tool, not a landing page.
- Component library: Tailwind CSS + shadcn/ui (clean, unstyled-by-default primitives that fit this aesthetic well). Keep custom CSS minimal.

**Pages:**
1. **`/` — Projects overview**: grid of project cards (name, severity badge, ingestion health status with last-updated time, session count, open issue count), "Add project" action (name + token form).
2. **`/projects/[id]` — Issue list**: paginated table (load more / infinite scroll on scroll event, not load-everything), severity badge, URL, elevated signals, first/last seen, status, filters for severity/status, and a date-range picker querying the accumulated Postgres history.
3. **`/projects/[id]/issues/[issueId]` — Issue detail**: metric breakdown + trend over selected range, status control, Gemini suggestion panel (root cause + fix) with a "Regenerate" button for medium/high issues.

**Data loading:** Fetch issue lists paginated from the backend; never fetch an unbounded result set. Trigger further loads only on scroll-near-bottom or explicit "Load more" click, and refetch fresh (not append) when filters/date range change.

### General engineering requirements
- Type-safe throughout (Pydantic on backend, TypeScript on frontend).
- Encrypt Clarity tokens at rest.
- Include Alembic migrations for the full schema above.
- Include a `.env.example` for both apps (Clarity handling, Gemini API key, DB connection, encryption key — no values, just the keys needed).
- Include a root `README.md` explaining `npm run dev`, environment setup, and the project structure.
- Do not implement deployment/infra config — local dev only for now.

Start by scaffolding the monorepo structure and root dev script, then the Postgres schema + migrations, then the FastAPI app skeleton with the ingestion scheduler and endpoints, then the Next.js app with the three pages using mock/seeded data until the backend is wired up.