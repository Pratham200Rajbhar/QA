# CLAUDE.md

This file is the source of truth for how to work in this repo. Follow it exactly — don't improvise conventions, don't "helpfully" deviate, and don't reintroduce something this file says not to do just because it seems reasonable in the moment.

---

## Project

Clarity QA Dashboard — a SaaS monitoring tool. FastAPI backend (`apps/api`), Next.js frontend (`apps/web`), Postgres database, npm workspaces monorepo. Ingestion is fully automated via a background scheduler — **never add a manual "fetch"/"ingest" trigger to the API or UI.** If a task seems to need one, stop and ask instead of adding it.

---

## Hard rules — do not violate these

### 1. Colors and styling — no invention, no drift
- **Never invent a hex code.** All colors come from the design tokens defined in `apps/web/lib/theme.ts` (or Tailwind config `theme.extend.colors`) — reference them by name (`bg-surface`, `text-danger`, etc.), never write `#3B82F6` or similar inline.
- **Severity and status colors are fixed and must be reused everywhere**, not redefined per component:
  - High severity → red / danger
  - Medium severity → amber / warning
  - Low severity → gray/neutral (not green — green is reserved for "healthy"/"resolved" states only)
  - Healthy / resolved / success → green
  - Failing / error → red
  - Degraded / pending → amber
- If you need a new color for a new use case, **stop and ask** rather than picking one. Do not introduce a second red, a second gray-scale, or a "close enough" shade.
- Light theme only. Do not add dark mode logic, `dark:` Tailwind variants, or a theme toggle unless explicitly asked.
- No gradients, drop shadows beyond `shadow-sm`, glow/neon effects, or decorative background patterns. Flat surfaces, 1px borders (`border-gray-200` equivalent token), generous whitespace. This is an internal SaaS tool, not a marketing site.
- Reuse existing components (`Badge`, `Card`, `Table`, etc. from shadcn/ui setup) instead of writing new one-off styled `div`s that duplicate what already exists. Before creating a new component, check `apps/web/components/` for one that already does this.

### 2. No hallucinated APIs, libraries, or config
- Do not invent FastAPI, SQLAlchemy, Next.js, or shadcn/ui APIs that "sound right." If unsure whether a method/prop/import exists, say so explicitly rather than guessing, or check the installed package version in `package.json`/`requirements.txt` first.
- Do not add a new dependency without checking if the functionality already exists in a dependency already in `package.json` / `requirements.txt`.
- Match the Python/Node versions and package versions already pinned in the repo — don't silently bump or assume a newer API surface.

### 3. Database and migrations
- **Never edit the database schema by hand outside Alembic migrations.** Every schema change is a new migration file, generated and reviewed — never a raw `ALTER TABLE` run manually, never a model change without a matching migration.
- Never write a migration that drops or renames a column/table without explicitly flagging it as destructive in the response before running it.
- Match existing naming conventions exactly: snake_case table/column names, plural table names (`issues`, `projects`), `_id` suffix for foreign keys, `created_at`/`updated_at` timestamp columns on every table.

### 4. Ingestion, scheduling, and budget logic
- The Clarity request budget (10/project/day) is a hard cap enforced in code, not a soft guideline. Any change touching `services/budget_planner.py` or `services/scheduler.py` must preserve this cap — never remove or bypass the check "for testing" and leave it removed.
- Never add a code path where ingestion can be triggered by an HTTP request. Ingestion is scheduler-only.
- All scheduler/ingestion logic must be idempotent against `ingestion_runs` — don't add logic that relies on in-memory state surviving a restart.

### 5. Secrets and tokens
- Never print, log, or return a Clarity token or Gemini API key in a response, error message, or log line — mask it (e.g. `sk-***1234`) if it must appear at all.
- Never write a real API key/token into a committed file, seed script, or test fixture. Use `.env` and `.env.example` (keys only, no values) as already set up.
- Don't disable or work around the token encryption-at-rest logic to "make debugging easier."

### 6. Don't silently change scope
- If a request implies changing something covered by this file (a color, a schema convention, the ingestion model, pagination behavior), **flag it explicitly** before doing it — don't quietly go along with a prompt that conflicts with these rules, since conflicting prompts are often mistakes, not intentional changes.
- Don't add features, pages, or endpoints that weren't asked for "while you're in there." Stick to the scope of the current task.

---

## Conventions to follow

### Backend (FastAPI)
- Pydantic v2 schemas for all request/response bodies — never return raw SQLAlchemy model objects.
- DB sessions via dependency injection (`Depends(get_db)`), never a module-level global session.
- Every endpoint has explicit response models and status codes — no bare `dict` returns.
- Errors return structured JSON (`{"detail": "..."}`) with correct HTTP status codes — never leak stack traces or raw exception text to the client.
- All list endpoints are paginated by default (`limit`/`cursor` or `limit`/`offset`) — never add an endpoint that returns an unbounded result set.
- Structured logs include `ingestion_run_id` or `request_id` for correlation — no bare `print()` statements.

### Frontend (Next.js)
- TypeScript strict mode — no `any` without a comment explaining why it's unavoidable.
- Server components by default; only mark `"use client"` where interactivity actually requires it.
- Data fetching for lists is paginated and event-driven (scroll/click/filter-change triggers the next fetch) — never fetch-all-then-paginate-client-side.
- Reuse the shared `apiClient` (or equivalent fetch wrapper) for all backend calls — don't write ad hoc `fetch()` calls scattered across components.
- Sentence case for all UI copy (buttons, labels, headings) — no Title Case, no ALL CAPS, no exclamation marks in system copy.

### General
- Keep functions and files focused — don't grow a single file into a catch-all. Split when a file starts doing two unrelated things.
- Comment *why*, not *what* — don't narrate obvious code.
- No commented-out dead code left in commits.
- Before marking a task done, actually run/build the affected app locally if possible and confirm it starts without errors — don't assume.

---

## When in doubt

Ask a clarifying question rather than guessing on: colors/design decisions not covered above, schema changes, anything touching the request-budget cap, or anything that would add a manual trigger to an automated flow. Guessing wrong here is expensive to unwind later — asking is cheap.