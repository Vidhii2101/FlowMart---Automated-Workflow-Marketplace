# FlowMart: What to Build Next

Status as of 10 Dec 2026, branch `Feature-schedule-v1`.

**Already done:** Razorpay purchases and webhooks, wallet credits with Razorpay top-ups, Google sign-in, email verification with a login code (OTP), admin Buyers / Orders / Messages pages, About and Contact pages, and timestamps stored in UTC.

The work below is in priority order.

---

## 1. Launch blockers (small, about 1 day)

Real users would hit these, so fix them first.

### 1.1 Forgot password sends no email
- **Now:** `POST /auth/forgot-password` creates a reset token but sends no email. Outside production, the token comes back in the response and the page shows it. In production, users have no way to reset their password.
- **Fix:** email a reset link (`FRONTEND_URL/reset-password?token=…`) with `email_service`, the same way verification links work. Add a `/reset-password` page and remove `demo_token`.
- **Files:** `backend/app/routes/misc.py`, `backend/app/services/email_service.py`, `frontend/src/Pages/ForgotPassword.jsx`

### 1.2 Policy pages are missing
- **Now:** the footer links to FAQ, Privacy Policy, Terms and Refund Policy, and the register page links to Terms & Conditions. All of them are `#` links to pages that don't exist.
- **Why it matters:** Razorpay requires Privacy Policy, Terms, Refund & Cancellation and Contact pages on the site before it activates live payments.
- **Fix:** add `/privacy`, `/terms`, `/refund-policy` and `/faq` pages and point the links at them. The policy text needs to come from the business.
- **Files:** `frontend/src/Components/Footer.jsx`, `frontend/src/Pages/Register.jsx`, `frontend/src/App.jsx`

### 1.3 No limit on requests that send email
- **Now:** nothing limits how often these can be called:
  - `POST /auth/register` sends a verification email to any address, so someone can flood a stranger's inbox.
  - `POST /contact` can be submitted endlessly.
  - `POST /auth/login` creates a new code on every call, which gets around the 30-second resend wait.
  - The login password check can be retried endlessly.
- **Fix:** add per-IP and per-email limits on register, login, resend-verification, forgot-password and contact. Make login respect the 30-second code wait when a code is already pending.
- **Files:** `backend/app/routes/auth.py`, `backend/app/routes/misc.py`, `backend/app/services/auth_service.py`

### 1.4 Users are logged out every hour
- **Now:** access tokens last 60 minutes (`ACCESS_TOKEN_EXPIRE_MINUTES`) and nothing renews them, even with "Remember me" ticked. Since every login now needs an emailed code, this will be noticeable.
- **Fix:** add refresh tokens, or longer tokens when "Remember me" is ticked. Either way, the frontend should send users to login when a request returns 401.
- **Files:** `backend/app/core/security.py`, `backend/app/routes/auth.py`, `frontend/src/Services/api.js`

---

## 2. Scheduled runs (the main feature for this branch, 3–5 days)

Workflows only run when someone clicks **Run now**. The full design is in [scheduled-flow-implementation-blueprint.md](scheduled-flow-implementation-blueprint.md).

**Already in place:**
- buyer setup: inputs and connected apps (`buyer_service`, `connections`)
- the run engine and run history (`execution_service`, `workflow_executions`)
- credit checks and charging per run (`wallet_service`)

**Still to build:**
1. **Schedule storage:** a table with the schedule (cron), time zone, a readable description, enabled or paused, next run time and last run time, one per buyer installation.
2. **Turning plain English into a schedule:** for example "every Monday 9am" becomes a validated cron expression in the user's time zone.
3. **A timer worker:** it finds schedules that are due and starts them, without running the same one twice. The current worker only works with a single backend process; scheduling needs a database lock or a separate worker process.
4. **Credit rules for scheduled runs:** check the balance first, skip and record the run if credits are too low, and decide whether failed runs are charged (see 3.1).
5. **Endpoints and screens:** set, pause, resume and delete a schedule; show the next run and a history of scheduled runs on the Run Workflow page.
6. **Keeping schedules safe:** pause the schedule when a connected app is disconnected, when the workflow is unpublished or when the purchase is refunded.

---

## 3. Money decisions still open

### 3.1 Credits for failed runs
- **Now:** 5 credits are taken when a run starts and are **not** returned if the run fails.
- **Decision needed:** refund on failure, or keep the credits? Decide before scheduled runs ship, because a broken schedule would keep using up credits.
- **Where to change it:** `execution_service.execute`, adding a refund transaction type in `wallet_service`.

### 3.2 Admin refunds
- **Now:** a refund made in the Razorpay dashboard is recorded through the webhook and removes the buyer's access. Admins can't start a refund from FlowMart.
- **Fix:** add a "Refund" button on the admin Order page that calls the Razorpay refund API.

---

## 4. Fake or placeholder content users can see

| Where | Problem |
|---|---|
| Home page featured cards (`Pages/Home.jsx`) | Hard-coded workflows, prices in **$** instead of ₹, and every "Learn More" goes to `/workflow/1` |
| Workflow details (`Pages/WokFlowDetails.jsx`) | Every workflow shows the "Productivity" label and a "G" icon; "How It Works" is generic text |
| Buyer dashboard (`Pages/BuyerDashBoard.jsx`) | "Active Automations" repeats the purchase count; "Recommended for You" is just the first 3 workflows; made-up sample workflows appear when loading fails |
| `frontend/src/Admin/` | `AddWorkFlow.jsx`, `EditWorkFlow.jsx` and `DashBoard.jsx` are empty files; delete them or build them |

---

## 5. Setup before going live

- [ ] **SMTP:** set `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM_EMAIL`. Without them, production refuses to send verification emails and login codes.
- [ ] **Admin email:** change `ADMIN_EMAIL` from the `@example.com` placeholder to a real inbox. The admin needs to receive login codes.
- [ ] **Razorpay:** switch to live keys, and add the webhook `https://<api-domain>/payments/razorpay/webhook` for `payment.captured`, `order.paid`, `payment.failed` and `refund.processed`, with `RAZORPAY_WEBHOOK_SECRET` set.
- [ ] **Leaked key:** rotate the `COMPOSIO_API_KEY` that is committed in `backend/.env.example` and blank it in that file.
- [ ] **`FRONTEND_URL`:** set it to the production site. Verification links are built from it.
- [ ] **`MIN_CREDITS_TO_RUN`:** the local `.env` has `5`; the intended rule is `10`.
- [ ] **Backend process count:** run uvicorn without `--workers` until the run worker is redesigned (see section 2).
- [ ] **Migrations:** run `python migrations/migrate.py` on every environment. Migrations go up to `0008`.

---

## Suggested order

1. Section 1: launch blockers
2. Decide 3.1, credits for failed runs
3. Section 2: scheduled runs
4. Section 4: placeholder content, and 3.2 admin refunds
5. Section 5: setup, before switching Razorpay to live mode
