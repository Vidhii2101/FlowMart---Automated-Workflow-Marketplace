# FlowMart Project Documentation

A guide for developers joining FlowMart: what the product is, what has been built, how the pieces fit together, and which outside services it relies on and why.

> **Related docs**
> - [WORKFLOW_AUTOMATION.md](WORKFLOW_AUTOMATION.md): how the AI workflow engine works, step by step, with code links
> - [NEXT_STEPS.md](../NEXT_STEPS.md): what's left to build and the go-live checklist
> - [scheduled-flow-implementation-blueprint.md](../scheduled-flow-implementation-blueprint.md): design for scheduled runs, not built yet

---

## Contents

1. [What FlowMart is](#1-what-flowmart-is)
2. [What has been built](#2-what-has-been-built)
3. [Architecture](#3-architecture)
4. [Third-party services](#4-third-party-services)
5. [Libraries and frameworks](#5-libraries-and-frameworks)
6. [Repository layout](#6-repository-layout)
7. [Data model](#7-data-model)
8. [Key flows](#8-key-flows)
9. [API reference](#9-api-reference)
10. [Frontend guide](#10-frontend-guide)
11. [Security](#11-security)
12. [Running the project locally](#12-running-the-project-locally)
13. [Configuration reference](#13-configuration-reference)
14. [Testing](#14-testing)
15. [Known limits and gotchas](#15-known-limits-and-gotchas)
16. [Glossary](#16-glossary)

---

## 1. What FlowMart is

**FlowMart is a marketplace for ready-to-use automation workflows that run with AI.**

A workflow is a small automation such as "save Gmail attachments to Google Drive" or "post new form responses to Slack". Instead of building automations themselves in a tool like Zapier, users buy a workflow that's already built and tested, connect their own apps, and run it.

What makes FlowMart different is how workflows are made and run:

- **Made from plain English.** An admin describes the automation in a sentence or two. AI works out which inputs and apps it needs and writes a detailed instruction set, the **runbook**.
- **Run by an AI agent.** When a buyer runs a workflow, an AI agent follows the runbook and acts in the buyer's own apps (Gmail, Drive, Sheets, Slack, Notion and others) through **Composio**.
- **Paid per use.** Buyers pay once for a workflow, then use **credits** for each run.

### Who uses it

| Role | What they do |
|---|---|
| **Visitor** (not logged in) | Browses workflows and reads About, Contact and the policy pages. Can't see workflow details or buy. |
| **Buyer** | Registers, buys workflows, connects their apps, runs workflows and watches them live, tops up credits, tracks orders. |
| **Admin** | Builds workflows from prompts, tests them with their own connected apps, publishes them, and manages buyers, orders and contact messages. |

### A typical journey

1. The admin writes: *"Find Gmail emails with attachments from the last day and save the attachments to a Drive folder."*
2. FlowMart's AI finds the inputs (the folder name) and apps (Gmail, Google Drive) and writes the runbook. The admin connects their own accounts, runs a test, and publishes.
3. A buyer finds it on **Browse**, pays through **Razorpay**, connects **their** Gmail and Drive, enters their folder name and clicks **Run now**.
4. The agent runs; the buyer sees each step live ("Gmail: fetch emails" ✓, "Google Drive: upload file" ✓), and 5 credits come out of their wallet.

---

## 2. What has been built

| Area | Features |
|---|---|
| **Accounts** | Email registration with **email verification**; login with password plus a **6-digit code by email (OTP)**; **Google sign-in**; **forgot/reset password** by email; profile editing |
| **Marketplace** | Public Browse page with category filter and sorting; workflow details (logged-in users only); Categories page |
| **Payments** | One-time workflow purchases through **Razorpay**, with checks on both the browser confirmation and Razorpay webhooks; free workflows skip payment; order history |
| **Wallet and credits** | 10 free credits on sign-up; 5 credits per run; at least 10 credits needed to run; top-ups at ₹5 per credit (minimum 5) through Razorpay; credit history |
| **Workflow builder (admin)** | Prompt → AI analysis → inputs and apps → AI-written runbook (checked by code) → test run → publish/unpublish |
| **Workflow runs (buyer)** | Per-buyer setup with their own app accounts and inputs; on-demand runs; **live step-by-step progress over WebSocket**; run history |
| **Admin panel** | Dashboard stats; workflow management; **Buyers** page (search, filter, details); **Orders** page (status tabs, payment attempts); **Messages** inbox for contact-form messages |
| **Content pages** | Home, About, Contact (form saved to the database), Privacy Policy, Terms & Conditions, Refund & Cancellation Policy |
| **Platform** | All times stored in UTC; plain SQL migrations; seed data for development; 55 automated backend tests |

Not built yet: scheduled (timed) runs, rate limiting on sign-up and login, token refresh, refunds started from the admin panel, a button to disconnect an app. See [NEXT_STEPS.md](../NEXT_STEPS.md).

---

## 3. Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>React + Vite"]
    subgraph Backend["FastAPI backend (one process)"]
        API["REST API<br/>+ WebSocket"]
        Worker["Run worker<br/>(background tasks)"]
        Hub["Live event hub"]
    end
    DB[("MySQL / MariaDB")]
    OR["OpenRouter<br/>AI models"]
    CP["Composio<br/>app connections + tools"]
    RZ["Razorpay<br/>payments"]
    GG["Google<br/>Sign-In"]
    SMTP["SMTP provider<br/>email"]

    Browser -- "HTTPS / JSON (JWT)" --> API
    Browser -- "WebSocket: live run steps" --> API
    Browser -- "Checkout popup" --> RZ
    Browser -- "Sign-in popup" --> GG
    Browser -- "OAuth popup" --> CP
    API --> DB
    Worker --> DB
    API -- "analyze + runbook" --> OR
    Worker -- "agent run" --> OR
    Worker -- "app actions" --> CP
    API -- "connect apps" --> CP
    API -- "orders, verify" --> RZ
    RZ -- "webhooks" --> API
    API -- "verify ID token" --> GG
    API -- "verification, OTP, reset" --> SMTP
    Worker --> Hub --> API
```

**How it fits together:**

- **The frontend is a single-page React app.** It calls the backend with Axios and sends a JWT in the `Authorization` header. Third-party popups for checkout, Google sign-in and app OAuth open straight from the browser.
- **The backend is a single FastAPI process** that does three jobs:
  - serves the REST API and the WebSocket;
  - runs a **background worker** that executes workflow runs (see [execution_service.py](../backend/app/services/execution_service.py));
  - holds an **in-memory event hub** that passes live run steps to WebSocket clients (see [run_events.py](../backend/app/services/run_events.py)).
- **The database** is MySQL or MariaDB, accessed through SQLAlchemy. The schema comes from plain SQL migration files.
- **Code layers:** `routes/` handle HTTP only; `services/` hold the business rules and calls to outside services; `models/` define the tables; `schemas/` define request and response shapes.

---

## 4. Third-party services

Each entry says what the service is, why FlowMart uses it, where it appears in the code, its configuration, and what happens if it isn't configured or fails.

### 4.1 OpenRouter: AI models

| | |
|---|---|
| **What** | One API, compatible with OpenAI's, that reaches models from many providers (OpenAI, Anthropic, Google and others). |
| **Why** | Every AI step in FlowMart: analyzing an admin's prompt, writing the runbook, and powering the agent that runs workflows. Because of OpenRouter, the model can be changed with a setting instead of a code change. |
| **Where** | [llm.py](../backend/app/services/llm.py) for single questions; [agent_runner.py](../backend/app/services/agent_runner.py) for agent runs |
| **Config** | `OPENROUTER_API_KEY` (required), `OPENROUTER_BASE_URL`, `AGENT_LLM_MODEL` (default `openai/gpt-4.1-mini`), `RUNBOOK_LLM_MODEL` |
| **Data sent** | The workflow prompt and runbook, the buyer's inputs, and the data the agent reads from apps during a run |
| **If missing or down** | Analysis and runbook generation return a 502 error to the admin; runs fail with a clear error message. |

### 4.2 OpenAI Agents SDK: the agent loop

| | |
|---|---|
| **What** | OpenAI's open-source Python library (`openai-agents`) for agents that call tools in a loop. |
| **Why** | It does the work of an agent run: send the prompt and tools to the model, carry out the tools the model asks for, feed back the results, and repeat until there's a final answer. FlowMart points it at **OpenRouter**, not OpenAI. Streaming mode gives the live progress steps. |
| **Where** | [agent_runner.py](../backend/app/services/agent_runner.py) (`Agent`, `Runner.run_streamed`, `OpenAIChatCompletionsModel`) |
| **Config** | `AGENT_RUN_MAX_TURNS`, `AGENT_RUN_MAX_TOKENS`, `AGENT_RUN_TIMEOUT_SECONDS` |
| **Note** | Version pinned at `0.17.4`. It breaks with `openai` 2.45 or newer, so keep the pin in [requirements.txt](../backend/requirements.txt). |

### 4.3 Composio: connected apps and app actions

| | |
|---|---|
| **What** | A platform that handles login (OAuth) for hundreds of apps and turns their APIs into tools an AI agent can use. |
| **Why** | So FlowMart never builds or stores Gmail, Drive or Slack integrations or tokens itself. Users connect apps in a Composio popup; FlowMart keeps only an ID (`ca_…`). During a run, Composio's **Tool Router** gives the agent a few meta-tools to search for actions and carry them out, using **only that user's chosen accounts**. |
| **Where** | [composio_service.py](../backend/app/services/composio_service.py), [connections.py](../backend/app/routes/connections.py) (connect, finalize, disconnect), [agent_runner.py](../backend/app/services/agent_runner.py) (tools during a run) |
| **Supported apps** | The allowlist in [toolkits.py](../backend/app/services/toolkits.py): Gmail, Google Sheets, Drive, Calendar, Docs, Slack, Notion, GitHub, Outlook, HubSpot, Trello, Airtable, Discord, Linear, Jira |
| **Config** | `COMPOSIO_API_KEY` (required for apps); `FRONTEND_URL`, which builds the OAuth return URL `/oauth/callback` |
| **If missing or down** | Connecting returns a 502 error. Runs check that each account is still active before starting and ask the user to reconnect if not. |

### 4.4 Razorpay: payments

| | |
|---|---|
| **What** | An Indian payment gateway (UPI, cards, net banking, wallets). |
| **Why** | Workflow purchases and credit top-ups. FlowMart never handles card or UPI details: Razorpay's Checkout popup collects them. |
| **How it's used** | 1) The backend creates a Razorpay **order** for the exact amount. 2) The browser opens **Checkout**. 3) After payment, the browser sends Razorpay's signed response, which the backend **checks with HMAC** and then confirms by fetching the payment from Razorpay (correct amount, status `captured`). 4) **Webhooks** (`payment.captured`, `order.paid`, `payment.failed`, `refund.processed`) give the same result if the user closes the tab before step 3, and duplicate webhooks are ignored. |
| **Where** | [payment_service.py](../backend/app/services/payment_service.py), [wallet_service.py](../backend/app/services/wallet_service.py) (top-ups), [orders.py](../backend/app/routes/orders.py), [wallet.py](../backend/app/routes/wallet.py), [razorpay.js](../frontend/src/Services/razorpay.js) |
| **Config** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `PAYMENT_CURRENCY` (INR). The webhook URL is `https://<api>/payments/razorpay/webhook`. |
| **Note** | The REST API is called with `httpx`; there's no Razorpay Python SDK dependency. Use `rzp_test_…` keys in development. |

### 4.5 Google Identity Services: "Sign in with Google"

| | |
|---|---|
| **What** | Google's sign-in button and popup. |
| **Why** | Quick sign-up and login without a password. Google confirms the email address, so these accounts count as verified, and Google users skip the emailed login code. |
| **How** | The browser shows Google's button ([GoogleSignInButton.jsx](../frontend/src/Components/GoogleSignInButton.jsx)), receives an **ID token**, and sends it to `POST /auth/google`. The backend checks it with the `google-auth` library against `GOOGLE_CLIENT_ID` ([auth.py](../backend/app/routes/auth.py)). |
| **Config** | Backend `GOOGLE_CLIENT_ID` and frontend `VITE_GOOGLE_CLIENT_ID` (the same value). The site's address must be listed in the Google Cloud console under **Authorized JavaScript origins**. |

### 4.6 SMTP email provider

| | |
|---|---|
| **What** | Any standard SMTP service: Gmail with an App Password, SendGrid, Brevo, Amazon SES and others. |
| **Why** | Account emails: verification links, 6-digit login codes, password-reset links. |
| **Where** | [email_service.py](../backend/app/services/email_service.py) (sending and HTML templates), called from [auth_service.py](../backend/app/services/auth_service.py) |
| **Config** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`/`SMTP_USE_SSL`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` |
| **Development** | With no `SMTP_HOST`, emails, including links and codes, are **printed in the backend terminal** instead of sent. In production, missing SMTP is an error. |

### 4.7 MySQL / MariaDB: the database

| | |
|---|---|
| **Why** | Stores all application data. |
| **Access** | SQLAlchemy 2 through the PyMySQL driver ([connection.py](../backend/app/database/connection.py)). Every connection is set to UTC (`SET time_zone = '+00:00'`). |
| **Schema** | Plain SQL files in [backend/migrations/](../backend/migrations), applied with `python migrations/migrate.py` (see [§12](#12-running-the-project-locally)). |

---

## 5. Libraries and frameworks

**Backend** ([requirements.txt](../backend/requirements.txt), Python 3.10+)

| Library | Used for |
|---|---|
| `fastapi` | Web framework: REST routes, WebSocket, dependency injection, request validation |
| `uvicorn[standard]` | ASGI server; `[standard]` adds `websockets` for the live-updates socket |
| `SQLAlchemy` 2 | ORM and queries |
| `pymysql` | MySQL/MariaDB driver |
| `pydantic-settings` | Typed settings loaded from `backend/.env` ([config.py](../backend/app/core/config.py)) |
| `python-jose` | Creating and checking JWT access tokens ([security.py](../backend/app/core/security.py)) |
| `passlib` + `bcrypt` | Password hashing |
| `email-validator` | Email checks in request schemas |
| `google-auth` | Checking Google ID tokens |
| `httpx` | HTTP client for the Razorpay REST API; also used by the test client |
| `openai` | OpenAI-compatible client, pointed at OpenRouter |
| `openai-agents` | Agent loop (§4.2) |
| `composio`, `composio-openai-agents` | Composio SDK and its plug-in for the Agents SDK |
| `pytest` | Tests |

**Frontend** ([package.json](../frontend/package.json))

| Library | Used for |
|---|---|
| `react` 19, `react-dom` | UI |
| `react-router-dom` 7 | Page routing and route guards |
| `axios` | API client ([api.js](../frontend/src/Services/api.js)), which adds the JWT to every request |
| `lucide-react` | Icons |
| `tailwindcss` 3 (+ `postcss`, `autoprefixer`) | Styling |
| `vite` 8 | Dev server and build |
| `eslint` + React plugins | Linting (`npm run lint`) |

Browser-loaded scripts, not npm packages: **Razorpay Checkout** (`checkout.razorpay.com/v1/checkout.js`) and **Google Identity Services** (`accounts.google.com/gsi/client`). Both load only when needed.

---

## 6. Repository layout

```text
Flowmart/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app: routers, CORS, startup (seed + run worker)
│   │   ├── core/                # config.py (settings), security.py (JWT, hashing)
│   │   ├── database/            # connection.py (engine, UTC), types.py (UTCDateTime), seed.py
│   │   ├── models/              # SQLAlchemy tables
│   │   ├── schemas/             # Pydantic request/response models
│   │   ├── routes/              # HTTP + WebSocket endpoints (thin)
│   │   ├── services/            # Business logic and third-party calls
│   │   ├── auth_dependency.py   # get_current_user / get_optional_user / require_admin
│   │   └── auth_utils.py
│   ├── migrations/              # 0001…0008 *.sql, migrate.py, make_migration.py
│   ├── tests/                   # pytest suite (conftest blocks real email)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # All routes
│   │   ├── Pages/               # Public + buyer pages, auth pages, policy pages
│   │   ├── Admin/               # Admin pages (WorkflowSetup, Buyers, Orders, Messages)
│   │   ├── Components/          # Layouts, Navbar/Footer, OTP modal, RunSteps, LegalPage…
│   │   ├── Services/            # api.js, razorpay.js, runSocket.js
│   │   ├── config/legal.js      # Business details for policy pages (fill in!)
│   │   └── index.css            # Tailwind + light-theme overrides
│   └── package.json
├── docs/                        # This file + WORKFLOW_AUTOMATION.md
├── NEXT_STEPS.md
└── readme.md
```

**Backend services at a glance**

| Service | Responsibility |
|---|---|
| [auth_service.py](../backend/app/services/auth_service.py) | Email verification, login code (OTP), password reset |
| [email_service.py](../backend/app/services/email_service.py) | SMTP sending and email templates |
| [payment_service.py](../backend/app/services/payment_service.py) | Razorpay orders, signatures, webhooks |
| [wallet_service.py](../backend/app/services/wallet_service.py) | Credit balance, history, run charges, top-ups |
| [automation_service.py](../backend/app/services/automation_service.py) | Admin workflow builder (AI analysis, runbook) |
| [buyer_service.py](../backend/app/services/buyer_service.py) | Buyer setup and run-page state |
| [execution_service.py](../backend/app/services/execution_service.py) | Starting runs, background worker |
| [agent_runner.py](../backend/app/services/agent_runner.py) | The AI agent run (OpenRouter + Composio) |
| [run_events.py](../backend/app/services/run_events.py) | Live run events for the WebSocket |
| [composio_service.py](../backend/app/services/composio_service.py) | Composio client helpers |
| [llm.py](../backend/app/services/llm.py), [prompts.py](../backend/app/services/prompts.py) | Single-question AI calls and the system prompts |
| [admin_service.py](../backend/app/services/admin_service.py) | Data for the admin Buyers, Orders and Messages pages |

---

## 7. Data model

The tables, grouped by purpose. Each migration file shows the exact columns.

| Group | Table | Purpose | Migration |
|---|---|---|---|
| Accounts | `users` | Name, email, password hash, role (`buyer`/`admin`), sign-in method, Google ID, `is_active`, `email_verified` | 0001, 0008 |
| | `email_verification_tokens` | Sign-up verification links (hashed, 24 h, single use) | 0008 |
| | `login_otps` | The pending login code, one per user (hashed, 10 min, 5 tries) | 0008 |
| | `password_reset_tokens` | Reset links (hashed, 30 min, single use) | 0002 |
| Catalog | `workflows` | Listing (name, description, category, price, status) **and** automation (prompt, fields, apps, runbook, model, automation status) | 0001, 0003 |
| Commerce | `orders` | One per buyer per workflow; `pending` → `completed` / `failed` / `refunded` | 0002, 0004 |
| | `payments` | Each Razorpay checkout attempt for an order | 0004 |
| | `payment_webhook_events` | Webhook events already processed (prevents duplicates) | 0004 |
| Credits | `wallets` | Credit balance per user (can't go below 0) | 0005 |
| | `credit_transactions` | History of every credit change; each bonus, top-up or run is recorded once | 0005 |
| | `credit_topups` | Razorpay purchases of credits | 0005 |
| Automation | `user_tool_connections` | Connected app accounts (Composio `ca_…` ID, status) | 0003 |
| | `workflow_installations` | One user's runnable copy of a workflow (inputs, chosen accounts, readiness) | 0003 |
| | `workflow_executions` | Every run: status, result, steps, token usage, timestamps | 0003 |
| Other | `contact_messages` | Contact-form messages (`new`/`read`) | 0007 |
| | `newsletter_subscriptions` | Newsletter sign-ups | 0002 |

**Conventions**

- **All times are UTC.** Columns use the custom [`UTCDateTime`](../backend/app/database/types.py) type, so the API returns times like `2026-12-10T16:49:21+00:00` and browsers show local time ([migration 0006](../backend/migrations/0006_store_timestamps_in_utc.sql)).
- **Secrets are stored as hashes:** passwords with bcrypt; verification and reset tokens, login codes and login challenge IDs with SHA-256 or HMAC.
- **Money:** `DECIMAL(10,2)` rupees on orders; whole **paise** on payment rows, as Razorpay expects.

---

## 8. Key flows

### 8.1 Registration and email verification

1. `POST /auth/register` creates an **unverified** buyer, grants 10 credits, and emails a **Verify email** link (`FRONTEND_URL/verify-email?token=…`, valid 24 h).
2. The [VerifyEmail](../frontend/src/Pages/VerifyEmail.jsx) page sends the token to `POST /auth/verify-email`, then redirects to login.
3. Logging in before verifying returns `403 email_not_verified`, and the page offers a resend (60-second cooldown; only the newest link works).

### 8.2 Login with an emailed code (OTP)

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as Backend
    participant M as Email
    B->>API: POST /auth/login {email, password}
    API->>API: check password + email verified
    API->>M: 6-digit code (valid 10 min)
    API-->>B: {challenge_id, masked email, expires_in, resend_in: 30}
    B->>B: show code popup with 30 s resend timer
    B->>API: POST /auth/login/verify-otp {challenge_id, otp}
    API-->>B: {access_token (JWT), user}
```

- **Resending:** `POST /auth/login/resend-otp` replaces the code, so the old one stops working. Logging in again also replaces any pending code.
- **Limits:** 5 wrong tries ends the login, and a code works once.
- **Where:** [auth_service.py](../backend/app/services/auth_service.py), [OtpModal.jsx](../frontend/src/Components/OtpModal.jsx).
- **Exception:** Google sign-in skips this step.

### 8.3 Forgot password

`POST /auth/forgot-password` emails a reset link (30 min, single use) and gives the same answer whether or not the account exists. The [ResetPassword](../frontend/src/Pages/ResetPassword.jsx) page checks the link with `POST /auth/reset-password/check`, then `POST /auth/reset-password` sets the new password. A reset also verifies the email and cancels any pending login code.

### 8.4 Buying a workflow

1. `POST /orders/workflows/{id}/checkout` creates or reuses a `pending` order and a Razorpay order. Free workflows complete straight away.
2. The browser opens Razorpay Checkout ([razorpay.js](../frontend/src/Services/razorpay.js)).
3. On success, `POST /orders/{id}/verify` checks the signature and the payment, and marks the order `completed`.
4. The webhook does the same if the tab was closed. A full refund made in Razorpay marks the order `refunded` and removes access.

Only `completed` orders give access to a workflow.

### 8.5 Credits

| Rule | Value | Setting |
|---|---|---|
| Welcome bonus | 10 credits | `SIGNUP_BONUS_CREDITS` |
| Cost per buyer run | 5 credits | `RUN_COST_CREDITS` |
| Balance needed to start a run | 10 credits | `MIN_CREDITS_TO_RUN` |
| Price | ₹5 per credit | `CREDIT_PRICE_INR` |
| Minimum top-up | 5 credits | `MIN_TOPUP_CREDITS` |

- **When credits are taken:** in the same database transaction that creates the run, so a run that fails to start costs nothing ([wallet_service.charge_run](../backend/app/services/wallet_service.py)).
- **Top-ups:** use the same Razorpay pattern as purchases (`/wallet/topups`).
- **Admins** never pay for runs.

### 8.6 Building and running workflows (AI)

This is the core of FlowMart and has its own document: **[WORKFLOW_AUTOMATION.md](WORKFLOW_AUTOMATION.md)**. In short:

- **Admin:** prompt → AI analysis (OpenRouter) → connect apps (Composio) → AI-written runbook, checked by code → test run → publish.
- **Buyer:** connect own apps and fill in inputs → **Run now** → the background worker runs an AI agent (Agents SDK + OpenRouter model + Composio tools) → result and history.
- **Live progress:** the browser keeps a WebSocket open at `/executions/{id}/ws` and shows each step as it happens.

### 8.7 Admin panel

| Page | Route | Backed by |
|---|---|---|
| Dashboard | `/admin/dashboard` | `/workflows`, `/admin/buyers`, `/admin/orders`, `/admin/orders/stats`, `/admin/contact-messages` |
| Workflow builder | `/admin/workflows/:id/setup` | `/admin/workflows/...` |
| Buyers | `/admin/buyers` | `/admin/buyers`, `/admin/buyers/{id}` |
| Orders | `/admin/orders` | `/admin/orders`, `/admin/orders/{id}`, `/admin/orders/stats` |
| Messages | `/admin/messages` | `/admin/contact-messages` |

The admin account is created or updated on startup from `ADMIN_EMAIL` and `ADMIN_PASSWORD` ([seed.py](../backend/app/database/seed.py)).

---

## 9. API reference

Base URL in development: `http://127.0.0.1:8000`. Interactive docs: **`/docs`** (Swagger), which FastAPI generates.

Auth column: `—` means public, `user` means any logged-in user (`Authorization: Bearer <JWT>`), `admin` means admins only.

| Area | Method + path | Auth | Purpose |
|---|---|---|---|
| **Auth** | `POST /auth/register` | — | Create an account and send the verification email |
| | `POST /auth/verify-email` | — | Verify with the token from the link |
| | `POST /auth/resend-verification` | — | Send a new verification link |
| | `POST /auth/login` | — | Check the password and email a login code |
| | `POST /auth/login/verify-otp` | — | Exchange the code for a JWT |
| | `POST /auth/login/resend-otp` | — | Send a new code (after 30 s) |
| | `POST /auth/google` | — | Google ID token → JWT |
| | `POST /auth/forgot-password` | — | Email a reset link |
| | `POST /auth/reset-password/check` | — | Check whether a reset link still works |
| | `POST /auth/reset-password` | — | Set a new password |
| **Profile** | `GET`/`PATCH /users/me` | user | View or update name and email |
| **Catalog** | `GET /workflows/` | — (optional) | Published workflows; admins see all |
| | `GET /workflows/{id}` | user | Workflow details |
| | `POST`/`PUT`/`DELETE /workflows/...` | admin | Create, edit, delete listings |
| **Orders** | `POST /orders/workflows/{id}/checkout` | user | Start a purchase |
| | `POST /orders/{id}/verify` | user | Confirm a Razorpay payment |
| | `POST /orders/{id}/payment-failed` | user | Record a failed payment attempt |
| | `GET /orders/me`, `GET /orders/{id}` | user | Own orders |
| **Payments** | `POST /payments/razorpay/webhook` | signature | Razorpay webhooks |
| **Wallet** | `GET /wallet` | user | Balance, rules, history |
| | `POST /wallet/topups` (+ `/{id}/verify`, `/{id}/payment-failed`) | user | Buy credits |
| **Apps** | `GET /connections` | user | Connected accounts |
| | `POST /connections/connect` | user | Start Composio OAuth |
| | `POST /connections/{id}/finalize` | user | Confirm the account is active |
| | `DELETE /connections/{id}` | user | Remove an account |
| **Buyer runs** | `GET /my/workflows`, `GET /my/workflows/{id}` | user | Purchased workflows; setup and run state |
| | `PUT /my/workflows/{id}/setup` | user | Save inputs and chosen accounts |
| | `POST /my/workflows/{id}/run` | user | Start a run (202) |
| **Runs** | `GET /executions/{id}` | user | Run status and result |
| | `WS /executions/{id}/ws` | token in first message | Live updates |
| **Workflow builder** | `GET /admin/workflows/{id}/automation` | admin | Builder state |
| | `POST .../automation/analyze`, `PUT .../automation/setup` | admin | AI analysis; save setup and generate runbook |
| | `POST .../automation/test-run`, `POST .../publish`, `POST .../unpublish` | admin | Test and publish |
| **Admin** | `GET /admin/buyers`, `GET /admin/buyers/{id}` | admin | Buyers with stats; buyer details |
| | `GET /admin/orders`, `GET /admin/orders/{id}`, `GET /admin/orders/stats` | admin | Orders and revenue |
| | `GET /admin/contact-messages`, `PATCH .../{id}` | admin | Messages inbox |
| | `GET`/`PATCH`/`DELETE /admin/users/...` | admin | User management |
| **Public** | `POST /contact`, `POST /newsletter/subscribe` | — | Contact form, newsletter |

**Error format.** Errors use FastAPI's `{"detail": ...}`. Errors the UI needs to act on carry a code, for example `{"detail": {"code": "insufficient_credits", "message": "...", "balance": 4}}`. Common codes:

| Code | Meaning |
|---|---|
| `email_not_verified` | Login attempted before verifying the email |
| `invalid_otp` | Wrong login code |
| `otp_expired` | Login code too old |
| `login_expired` | Login session ended; log in again |
| `resend_too_soon` | Resend requested before the cooldown ended |
| `insufficient_credits` | Not enough credits to run |
| `already_running` | This workflow already has a run in progress |
| `reconnect_required` | A connected app account is no longer valid |
| `invalid_token`, `expired_token` | Verification or reset link problems |

---

## 10. Frontend guide

**Routing** is all in [App.jsx](../frontend/src/App.jsx). Pages that need a login are wrapped in [`ProtectedRoute`](../frontend/src/Components/ProtectedRoute.jsx) (`role="buyer"` or `role="admin"`).

| Area | Routes |
|---|---|
| Public | `/`, `/browse`, `/about`, `/contact`, `/privacy`, `/terms`, `/refund-policy` |
| Auth | `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/oauth/callback` |
| Buyer | `/dashboard`, `/workflow/:id`, `/my-workflows`, `/my-workflows/:id`, `/categories`, `/orders`, `/wallet`, `/profile` |
| Admin | `/admin/dashboard`, `/admin/workflows/:id/setup`, `/admin/buyers`, `/admin/orders`, `/admin/messages` |

**Logged-in state.** After login, the JWT and user object are saved in `localStorage` (when "Remember me" is ticked) or `sessionStorage`. [api.js](../frontend/src/Services/api.js) attaches the token to every request.

**Layouts**

- [Navbar](../frontend/src/Components/Navbar.jsx) + [Footer](../frontend/src/Components/Footer.jsx) on public pages. The navbar shows Categories only to buyers.
- [BuyerPageLayout](../frontend/src/Components/BuyerPageLayout.jsx), with the sidebar, on buyer pages. Browse also uses it when a buyer is logged in.
- [adminUi.jsx](../frontend/src/Admin/adminUi.jsx) on the admin list pages.

**Reusable pieces**

- [OtpModal](../frontend/src/Components/OtpModal.jsx): the login code popup
- [ResendVerification](../frontend/src/Components/ResendVerification.jsx): the resend-link box
- [GoogleSignInButton](../frontend/src/Components/GoogleSignInButton.jsx)
- [RunSteps](../frontend/src/Components/RunSteps.jsx): live step list
- [LegalPage](../frontend/src/Components/LegalPage.jsx): shared policy page layout
- [runSocket.js](../frontend/src/Services/runSocket.js): WebSocket client with reconnect and fallback

**Styling gotcha.** The app has a **light** theme, but many older components use dark-theme class names. [index.css](../frontend/src/index.css) remaps them, for example `.text-white` → dark slate and `.bg-black` → white. For new code, use the `flowdark-*` and `flowlime` theme colours from [tailwind.config.js](../frontend/tailwind.config.js) (`flowlime` is the brand blue `#2563EB`) or plain `slate-*` classes, not `text-white`.

---

## 11. Security

| Topic | How it's handled |
|---|---|
| Passwords | bcrypt hashes; at least 8 characters |
| Sessions | JWT (`python-jose`), 60-minute lifetime; role in the token, checked on admin routes |
| Two-step login | Emailed 6-digit code, stored hashed, valid 10 min, 5 tries, single use |
| Email ownership | Verification required before password login |
| Account discovery | Forgot-password and resend-verification give the same answer whether or not an account exists |
| Payments | Server-side amounts; Razorpay signatures checked with HMAC; payments re-fetched from Razorpay; duplicate webhooks ignored |
| Card / UPI data | Never touches FlowMart (Razorpay Checkout) |
| App credentials | Never touch FlowMart (Composio OAuth); runs are limited to the user's chosen accounts |
| AI safety | Runbooks checked by code (no leaked test values or account IDs); buyer inputs marked as data, not instructions; success needs a real app action |
| WebSocket | Token sent as the first message, not in the URL; users see only their own runs |
| Tests | The test suite blocks real email ([conftest.py](../backend/tests/conftest.py)) |

---

## 12. Running the project locally

**Prerequisites:** Python 3.10+, Node.js 20+, MySQL 8+ or MariaDB running locally.

**Backend**

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                 # then fill in values (see §13)
# create the database once, e.g.: CREATE DATABASE flowmart;
python migrations/migrate.py         # apply all migrations (status: `migrate.py status`)
uvicorn app.main:app --reload        # http://127.0.0.1:8000  (docs at /docs)
```

On startup the backend seeds an admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD`. In development it also creates demo workflows and a demo buyer, `demo@flowmart.local` / `Demo@123456`, marked as verified. Don't run uvicorn with `--workers`, because the run worker must be a single process.

**Frontend**

```bash
cd frontend
npm install
echo "VITE_GOOGLE_CLIENT_ID=<your Google OAuth client id>" > .env   # no .env.example yet
npm run dev                          # http://localhost:5173
```

**New migration:** `python migrations/make_migration.py "describe change"` creates the next numbered `.sql` file with `-- migrate:up` and `-- migrate:down` sections. `python migrations/migrate.py rollback` undoes the last one.

**Without the outside services:**
- **No SMTP:** emails print in the backend terminal.
- **No Razorpay keys:** checkout returns "Payments are not configured", but free workflows still work.
- **No OpenRouter or Composio keys:** the workflow builder and runs return clear errors.

---

## 13. Configuration reference

**Backend `backend/.env`** ([config.py](../backend/app/core/config.py); full list in [.env.example](../backend/.env.example))

| Group | Variables |
|---|---|
| App | `ENVIRONMENT` (`development`/`production`), `DATABASE_URL`, `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `CORS_ORIGINS`, `FRONTEND_URL` |
| Admin seed | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `SEED_DEMO_DATA` |
| Google | `GOOGLE_CLIENT_ID` |
| AI | `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `AGENT_LLM_MODEL`, `RUNBOOK_LLM_MODEL`, `AGENT_RUN_MAX_TURNS`, `AGENT_RUN_MAX_TOKENS`, `AGENT_RUN_TIMEOUT_SECONDS`, `RUN_WORKER_CONCURRENCY` |
| Apps | `COMPOSIO_API_KEY` |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `PAYMENT_CURRENCY` |
| Credits | `SIGNUP_BONUS_CREDITS`, `RUN_COST_CREDITS`, `MIN_CREDITS_TO_RUN`, `CREDIT_PRICE_INR`, `MIN_TOPUP_CREDITS`, `MAX_TOPUP_CREDITS` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`, `SMTP_USE_SSL`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` |
| Account security | `EMAIL_VERIFICATION_EXPIRE_HOURS`, `VERIFICATION_RESEND_SECONDS`, `LOGIN_OTP_EXPIRE_MINUTES`, `LOGIN_OTP_RESEND_SECONDS`, `LOGIN_OTP_MAX_ATTEMPTS`, `PASSWORD_RESET_EXPIRE_MINUTES`, `PASSWORD_RESET_RESEND_SECONDS` |

**Frontend `frontend/.env`:** `VITE_GOOGLE_CLIENT_ID`. `VITE_API_URL` is also present but **not used yet** (see §15).

**Frontend `src/config/legal.js`:** business name, address, support email, jurisdiction and policy date for the Privacy, Terms, Refund and Contact pages. **Fill these in before going live.**

---

## 14. Testing

```bash
cd backend && venv/bin/python -m pytest tests -q
```

| File | Covers |
|---|---|
| [test_auth.py](../backend/tests/test_auth.py) | Registration, verification links, login codes (expiry, resend, attempts) |
| [test_password_reset.py](../backend/tests/test_password_reset.py) | Reset emails, single-use and expiring links, cooldown |
| [test_payments.py](../backend/tests/test_payments.py) | Checkout, signature and amount checks, webhooks, refunds |
| [test_wallet.py](../backend/tests/test_wallet.py) | Bonus, run charges, minimum balance, top-ups |
| [test_admin.py](../backend/tests/test_admin.py) | Admin buyers, orders and messages APIs; contact form |
| [test_run_events.py](../backend/tests/test_run_events.py) | Step labels, WebSocket auth and streaming, worker events |

The tests use in-memory SQLite and replace Razorpay, OpenRouter, Composio and email with fakes, so they need no keys or network. Frontend checks: `npm run lint` and `npm run build`.

---

## 15. Known limits and gotchas

- **The API address is hardcoded** in [api.js](../frontend/src/Services/api.js) as `http://127.0.0.1:8000`. `VITE_API_URL` in `frontend/.env` is ignored, so change `api.js` before deploying.
- **One backend process only.** The run queue and the live-event hub are in memory. Scaling out needs Redis or similar.
- **On-demand runs only.** Scheduled runs are designed but not built.
- **Sessions:** JWTs last 60 minutes and nothing renews them, so users are logged out hourly. Logins can't be revoked before they expire.
- **No rate limiting** on registration, login or the contact form yet.
- **Failed runs keep their credits**; there's no automatic refund.
- **No disconnect button** for connected apps (the API exists).
- **Placeholder content remains**: hard-coded featured cards on the home page, and generic labels on the workflow details page. See [NEXT_STEPS.md §4](../NEXT_STEPS.md).
- **Empty files:** `Admin/AddWorkFlow.jsx`, `Admin/EditWorkFlow.jsx` and `Admin/DashBoard.jsx` are empty.

---

## 16. Glossary

| Term | Meaning |
|---|---|
| **Workflow** | A product in the marketplace, and also the automation definition behind it |
| **Prompt** | The admin's plain-English description of what a workflow does |
| **Runbook** | The AI-written, code-checked instruction set the agent follows on every run |
| **Field / input** | A value a workflow needs. `admin` scope is fixed for everyone; `buyer` scope is entered by each buyer. |
| **Installation** | One user's copy of a workflow: their inputs and chosen app accounts |
| **Execution / run** | A single run of a workflow, kept in history |
| **Toolkit** | A Composio app integration (for example `gmail`) |
| **Connected account (`ca_…`)** | Composio's ID for one user's login to one app |
| **Tool Router** | Composio's feature that gives the agent search-and-execute meta-tools instead of every app action |
| **Credits** | Prepaid units spent on buyer runs |
| **OTP** | The one-time 6-digit login code sent by email |
| **Webhook** | A server-to-server notification from Razorpay about a payment |
