# FlowMart

FlowMart is a marketplace for ready-made automation workflows. Buyers browse, buy and manage workflows (for example "Gmail Attachment Saver" or "Form to Google Sheets"). Admins publish and edit workflows, manage buyers and track orders.

## Tech stack

| Layer    | Technology |
|----------|------------|
| Frontend | React 19, Vite, React Router, Tailwind CSS, Axios, lucide-react |
| Backend  | FastAPI, SQLAlchemy 2, Pydantic Settings, Uvicorn |
| Database | MySQL (via PyMySQL), schema managed with plain SQL migration files |
| Automation | OpenRouter LLMs + OpenAI Agents SDK, Composio for connected apps (Gmail, Sheets, Slack, ...) |
| Auth     | JWT (python-jose), bcrypt password hashing, Google sign-in (google-auth) |

## Features

- **Buyers:** register, log in (email/password or Google), browse and search workflows, view workflow details, purchase workflows, see orders, favorites, wallet and profile pages.
- **Admins:** dashboard with stats, add / edit / delete workflows, view buyers and users, manage orders.
- **Workflow automation:** every workflow is an automation (a "schedule flow"). When the admin creates a workflow they write its prompt, and FlowMart walks them through the rest (see [Workflow automation](#workflow-automation)).
- **Account:** forgot / reset password, newsletter subscription.
- **Seeding:** on startup the backend creates an admin account and (in development) demo workflows and a demo buyer.

## Project structure

```
Flowmart/
├── backend/
│   ├── migrations/           # Database migrations
│   │   ├── 0001_create_users_and_workflows.sql
│   │   ├── 0002_create_marketplace_tables.sql
│   │   ├── 0003_workflow_automation.sql
│   │   ├── make_migration.py # Creates a new, empty migration file
│   │   └── migrate.py        # Runs the migration files one by one
│   ├── app/
│   │   ├── core/             # Settings (config.py) and security helpers
│   │   ├── database/         # DB engine/session and seed data
│   │   ├── models/           # SQLAlchemy models (user, workflow, order, ...)
│   │   ├── routes/           # API routers (auth, workflows, admin, orders, users, misc)
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   └── main.py           # FastAPI app entry point
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── Admin/            # Admin pages (dashboard, add/edit workflow, buyers, orders)
    │   ├── Components/       # Navbar, Footer, cards, route guards
    │   ├── Pages/            # Public and buyer pages
    │   ├── Services/api.js   # Axios client (points to http://127.0.0.1:8000)
    │   └── App.jsx           # Routes
    ├── package.json
    └── vite.config.js
```

## Prerequisites

- Python 3.10+
- Node.js 20+ and npm
- MySQL 8+ (server running locally)

---

## 1. Database setup (MySQL)

Log in to MySQL and create the database:

```bash
mysql -u root -p
```

```sql
CREATE DATABASE flowmart CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Optional: a dedicated user instead of root
CREATE USER 'flowmart'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON flowmart.* TO 'flowmart'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

## 2. Backend setup (FastAPI)

```bash
cd backend

# Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create your environment file
cp .env.example .env
```

Edit `backend/.env` and set at least:

```env
DATABASE_URL=mysql+pymysql://root:root@localhost/flowmart   # user:password@host/database
SECRET_KEY=replace-with-a-long-random-secret
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=change-this-password
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | SQLAlchemy URL of the MySQL database (required; only MySQL is supported), e.g. `mysql+pymysql://user:pass@host:3306/flowmart`. |
| `SECRET_KEY` | Secret used to sign JWT tokens. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime (default `60`). |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID for Google sign-in (optional). |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | Admin account created on startup. |
| `SEED_DEMO_DATA` | `true` to seed demo workflows and a demo buyer (ignored in production). |
| `ENVIRONMENT` | `development` or `production`. |
| `CORS_ORIGINS` | Comma-separated list of allowed frontend origins. |
| `OPENROUTER_API_KEY` | OpenRouter key, used to analyze prompts, write runbooks and run workflows. |
| `AGENT_LLM_MODEL` | OpenRouter model ID for runs (default `openai/gpt-4.1-mini`). `RUNBOOK_LLM_MODEL` optionally overrides it for analysis and runbooks. |
| `AGENT_RUN_MAX_TURNS` / `AGENT_RUN_MAX_TOKENS` / `AGENT_RUN_TIMEOUT_SECONDS` | Limits for one run (defaults 30 / 3000 / 900). |
| `RUN_WORKER_CONCURRENCY` | How many runs execute at the same time (default 2). |
| `COMPOSIO_API_KEY` | Composio key, used to connect apps (OAuth) and call them during runs. |
| `FRONTEND_URL` | Where Composio sends the browser after an app login (`<FRONTEND_URL>/oauth/callback`). |

Tip: generate a secret key with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`.

## 3. Migrations

Migrations are plain MySQL `.sql` files in `backend/migrations/`, named `NNNN_description.sql`. `migrate.py` runs them one by one in number order and records each one in the `schema_migrations` table, so a file never runs twice.

Run every command from the `backend/` folder with the virtual environment active. The scripts read `DATABASE_URL` from `.env`.

```bash
cd backend
source venv/bin/activate
```

**Run all pending migrations (creates / updates the tables):**

```bash
python migrations/migrate.py
```

**See which migrations have run:**

```bash
python migrations/migrate.py status
```

**Create a new migration:**

```bash
python migrations/make_migration.py "add scheduled flows table"
# -> creates migrations/0003_add_scheduled_flows_table.sql
```

Open the new file and write the SQL under the two markers, then run `python migrations/migrate.py`:

```sql
-- Add scheduled flows table.

-- migrate:up
CREATE TABLE scheduled_flows (
    id INT NOT NULL AUTO_INCREMENT,
    workflow_id INT NOT NULL,
    cron VARCHAR(100) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_scheduled_flows_workflow FOREIGN KEY (workflow_id) REFERENCES workflows (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- migrate:down
DROP TABLE IF EXISTS scheduled_flows;
```

**Undo migrations:**

```bash
python migrations/migrate.py rollback      # undo the last migration
python migrations/migrate.py rollback 2    # undo the last 2 migrations
```

Rules for migration files:

- End every SQL statement with `;`. Lines starting with `--` are comments.
- Don't put `;` inside string values (the runner splits statements on `;`).
- Never edit a migration that has already run on a shared database. Add a new one instead.
- When you add or change a table, also update the matching SQLAlchemy model in `app/models/`.

> **Note:** the server no longer creates tables on startup. Run `python migrations/migrate.py` before the first `uvicorn` start, or startup fails when it tries to seed the admin account.

**Check the tables in MySQL:**

```bash
mysql -u root -p flowmart -e "SHOW TABLES;"
mysql -u root -p flowmart -e "SELECT * FROM schema_migrations;"
```

## 4. Run the backend

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API: http://127.0.0.1:8000
- Interactive API docs (Swagger): http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

## 5. Run the frontend

In a second terminal:

```bash
cd frontend
npm install        # first time only
npm run dev
```

The app opens at http://localhost:5173. The frontend calls the backend at `http://127.0.0.1:8000` (set in `frontend/src/Services/api.js`), so keep the backend running.

Other frontend commands:

```bash
npm run build      # Production build into frontend/dist
npm run preview    # Serve the production build locally
npm run lint       # Run ESLint
```

## Default accounts (development)

| Role  | Email | Password |
|-------|-------|----------|
| Admin | value of `ADMIN_EMAIL` in `.env` (default `admin@flowmart.local`) | value of `ADMIN_PASSWORD` (default `Admin@123456`) |
| Buyer | `demo@flowmart.local` | `Demo@123456` (only when `SEED_DEMO_DATA=true`) |

Change these before deploying anywhere public.

## Workflow automation

A workflow and its schedule flow are the same thing: the automation (prompt, inputs, apps, runbook) is stored on the workflow itself. Runs are on demand; nothing runs on a timer.

Admin flow:

1. **Create:** Admin Dashboard → *Add Workflow*. Fill in the listing (name, category, price, description) and the **schedule flow prompt**, for example *"Read the new rows in a Google Sheet, summarize them and email the summary to the recipient."* The workflow is saved as a **draft** and the setup page opens.
2. **Analyze:** the prompt is analyzed automatically. FlowMart lists the inputs it needs and the apps it uses.
3. **Inputs:** for each input choose *Fixed by admin* (same for every buyer, e.g. report style) or *Buyer fills in* (e.g. recipient). Enter fixed values, plus test values for buyer inputs.
4. **Apps:** click *Connect* to log in to each app in a popup, then choose the account to use for testing.
5. **Runbook:** *Save & generate runbook* writes the step-by-step instructions every run follows. Buyer inputs appear as `input.<key>` and are passed in at run time.
6. **Test run:** runs the workflow now with your test values and accounts, and shows the result and tool calls.
7. **Publish:** available after a successful test. Only published workflows are visible to buyers and can be bought. Changing the automation later requires *Unpublish* first, then a new test run.

Buyer flow:

1. **Buy:** open a published workflow and click *Purchase Workflow*. The button then changes to *Set up & run*.
2. **My Workflows:** the sidebar's *My Workflows* page (`/my-workflows`) lists every purchased workflow with its setup status and last run.
3. **Connect apps:** on the workflow's page, click *Connect* for each app and sign in with your own account in the popup. If you have several accounts for an app, choose which one to use.
4. **Fill in details:** enter the inputs the admin marked *Buyer fills in*, then *Save details*.
5. **Run:** click *Run now*. The page shows progress and the result, and keeps a run history. Run it again any time.

Each buyer's runs use only their own inputs and connected accounts. If an account has expired, the run is refused and the page asks you to reconnect. While the admin has a workflow unpublished for changes, buyers who own it see it as temporarily unavailable.

Notes:

- Runs execute on a background worker inside the API process, so run the backend as a single process (`uvicorn` without `--workers`). If the server restarts during a run, that run is marked failed and is not repeated.
- Workflows that existed before migration `0003` stay published, but have no automation until you open *Automation* and set it up.

## API overview

| Prefix | Purpose |
|--------|---------|
| `/auth` | Register, login, Google login, forgot / reset password |
| `/workflows` | List, view, create, update, delete workflows |
| `/orders` | Purchase a workflow, list my orders, get an order |
| `/users` | Get / update the current user's profile |
| `/admin` | Buyers and user management |
| `/admin/orders` | All orders and dashboard stats |
| `/newsletter` | Newsletter subscription |
| `/admin/workflows/{id}/automation` | Admin: analyze the prompt, save inputs/apps, generate the runbook, test run, publish / unpublish |
| `/connections` | Connect, verify and remove app accounts (Composio) |
| `/my/workflows` | Buyer: purchased workflows, their setup (`/{id}`, `/{id}/setup`) and runs (`/{id}/run`) |
| `/executions/{id}` | Poll the status and result of a run |

See http://127.0.0.1:8000/docs for the full list of endpoints and request bodies.

## Quick start (TL;DR)

```bash
# Terminal 1 – backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # then edit DATABASE_URL etc.
python migrations/migrate.py
uvicorn app.main:app --reload

# Terminal 2 – frontend
cd frontend
npm install
npm run dev
```
