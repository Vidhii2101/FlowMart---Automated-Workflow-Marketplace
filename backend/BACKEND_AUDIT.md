# Backend audit and structure

## Current baseline

Implemented endpoints are:

- `POST /auth/register`, `POST /auth/login`, `POST /auth/google`
- `GET /auth/protected` and `GET /auth/admin-test`
- `GET/PATCH /users/me` for the authenticated user's profile
- `POST /orders/workflows/{workflow_id}/purchase`, `GET /orders/me`, and `GET /orders/{id}`
- `GET /admin/orders` and `GET /admin/orders/stats`
- `POST /auth/forgot-password`, `POST /auth/reset-password`, and `POST /newsletter/subscribe`
- Workflow read/create/update/delete endpoints under `/workflows`
- Admin buyer listing plus user list/read/update/delete under `/admin`

Google sign-in expects a Google Identity Services ID token in `{ "credential": "..." }`. Configure `GOOGLE_CLIENT_ID` before enabling it. The backend verifies the token audience and verified email; it never trusts a client-supplied role.

## Demo seed data

In development, startup seeds an admin, a buyer, four workflows, and one completed order. Demo credentials are:

- Admin: `admin@flowmart.local` / `Admin@123456`
- Buyer: `demo@flowmart.local` / `Demo@123456`

Set `SEED_DEMO_DATA=false` to disable demo records. For a database that existed before these models were added, run `python migrations/migrate.py` against the configured database before starting the API.

## Recommended layout

```text
backend/
  app/
    core/              # settings, JWT, password hashing
    database/          # engine, session dependency, seeders
    models/            # SQLAlchemy entities
    schemas/           # request/response validation
    routes/             # HTTP controllers
    services/           # next extraction point for business logic
  migrations/           # SQL migration files + migrate.py runner
  requirements.txt
  .env.example
```

## Remaining production work

1. Add refresh-token rotation/revocation, password reset/email verification, login rate limiting, audit logs, and structured error responses.
2. Move workflow and user business logic from route modules into `services/`, and add pagination/filtering instead of loading every record.
3. Add automated tests for auth, role boundaries, Google account linking, duplicate emails, and admin self-protection.
4. Tables are created only by `python migrations/migrate.py`; the API no longer calls `create_all` on startup.
5. Add foreign keys for orders/purchases and define account deletion/anonymization rules before adding marketplace transactions.
