# Clarity QA Dashboard

A production-grade QA monitoring SaaS. Pulls behavioral analytics from Microsoft Clarity across multiple projects, accumulates history in Postgres (since Clarity only retains 3 days), scores friction into prioritized issues, and auto-generates root-cause/fix suggestions via Gemini.

**Ingestion is fully automated** — a background scheduler runs continuously. There is no manual fetch/ingest trigger anywhere in the product.

---

## Project structure

```
/
├── package.json              # root workspace config + "dev" script (concurrently)
├── apps/
│   ├── api/                  # FastAPI backend (Python 3.11+)
│   │   ├── app/
│   │   │   ├── main.py
│   │   │   ├── config.py
│   │   │   ├── db.py
│   │   │   ├── models/       # SQLAlchemy models
│   │   │   ├── schemas/      # Pydantic v2 schemas
│   │   │   ├── routers/      # projects.py, issues.py
│   │   │   └── services/     # clarity_client, scoring, gemini_client, scheduler, budget_planner
│   │   ├── alembic/          # migrations
│   │   ├── requirements.txt
│   │   └── .env.example
│   └── web/                  # Next.js 15 frontend (App Router, TypeScript)
│       ├── app/
│       ├── components/
│       ├── lib/
│       └── .env.example
└── README.md
```

---

## Prerequisites

- **Node.js** 20+
- **Python** 3.11+
- **PostgreSQL** 14+ running locally (or via Docker)

---

## Environment setup

### Backend (`apps/api/.env`)

Copy `apps/api/.env.example` to `apps/api/.env` and fill in all values:

```bash
cp apps/api/.env.example apps/api/.env
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `ENCRYPTION_KEY` | 32-byte Fernet key for token encryption (generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`) |
| `GEMINI_API_KEY` | Google Gemini API key |

### Frontend (`apps/web/.env.local`)

```bash
cp apps/web/.env.example apps/web/.env.local
```

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL (default: `http://localhost:8000`) |

---

## Running locally

Install Node dependencies (runs from root):

```bash
npm install
```

Run the database migrations (once, or after schema changes):

```bash
cd apps/api
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
```

Start both servers with a single command from the repo root:

```bash
npm run dev
```

This starts:
- **API** → `http://localhost:8000` (FastAPI + uvicorn, auto-reload)
- **WEB** → `http://localhost:3000` (Next.js dev server)
- API docs → `http://localhost:8000/docs`

Output is labeled `[API]` and `[WEB]` in your terminal.

---

## Architecture notes

### Automated ingestion
The FastAPI app starts an APScheduler `BackgroundScheduler` during its lifespan. Every project is assigned a request budget (max 10 Clarity API calls/day), allocated adaptively by traffic and issue severity. The scheduler is idempotent against `ingestion_runs` — safe to restart at any time without double-spending the budget.

### Severity scoring
Deterministic, rule-based (no AI). Normalizes rage-click, dead-click, script-error, and quickback rates against session volume; weights breakage signals (script errors, rage clicks) heavier than annoyance signals; outputs a 0–100 score mapped to Low/Medium/High via versioned thresholds in `scoring_config`.

### AI suggestions
Gemini is called automatically for Medium/High severity issues discovered during ingestion. Results are cached by issue fingerprint. The only user-facing AI action is a "Regenerate" button on the issue detail page.

### Token security
Clarity API tokens are encrypted at rest using Fernet symmetric encryption. Tokens are never logged, returned in API responses, or written to seed/test files.
