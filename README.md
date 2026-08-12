# Insurance Management Platform

A full-stack web application for managing the complete lifecycle of an insurance
policy — from customer registration through policy issue, premium collection and
claim settlement, to business reporting.

Built with **Flask + PostgreSQL** on the backend and **React + Tailwind CSS** on
the frontend, with JWT authentication and role-based access for three roles:
administrator, insurance agent and customer.

---

## Contents

- [What it does](#what-it-does)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Switching to PostgreSQL](#switching-to-postgresql)
- [Demo accounts](#demo-accounts)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Roles and permissions](#roles-and-permissions)
- [Running the tests](#running-the-tests)
- [Database migrations](#database-migrations)
- [Deployment](#deployment)
- [Design notes](#design-notes)

---

## What it does

### Customer management
Register customers (with or without a login account), search and filter them,
edit profiles, and view a full history page combining every policy, claim,
payment and document belonging to one customer. Deactivation is a soft delete,
so history survives for auditing.

### Policy management
Issue policies of five types (life, health, motor, home, travel) with an
auto-generated monthly premium schedule. Renew a policy — which extends the term
and schedules the new instalments — or cancel it, which is blocked while any
claim is still open. Policies flip to `expired` automatically once the end date
passes, and an expiry-alert endpoint lists everything lapsing inside a chosen
window. Every policy can be downloaded as a PDF schedule.

### Claim management
Customers file claims against their own active policies and attach supporting
documents. The workflow enforces its own rules: a claim cannot exceed the sum
assured, a rejection requires a written reason, an approval cannot exceed the
amount claimed, and a settled claim can never be re-opened. Administrators
assign claims to agents; agents verify the attached documents and record the
decision.

### Premium tracking
Instalment schedules with due dates, payment status, method and reference
number. Pending instalments become `overdue` automatically once the due date
passes, and a dedicated endpoint reports what is overdue and what falls due in
the next N days. Paid instalments cannot be deleted or paid twice.

### Document management
Uploads are restricted by extension and size, stored under a UUID filename (so a
malicious or duplicate name cannot collide or traverse the filesystem), and
served back only through an authenticated download route. Staff can mark a
document verified.

### Reports dashboard
Charts for premium collection, claim activity, policy mix and customer growth,
plus a monthly business table and a downloadable PDF management report.
Customers get their own scoped dashboard.

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, React Router 7, Vite |
| Styling | Tailwind CSS 4 |
| Charts | Chart.js 4 via react-chartjs-2 |
| HTTP client | Axios (with a JWT refresh interceptor) |
| Backend | Python 3.13, Flask 3 (application factory + blueprints) |
| Database | PostgreSQL 18 (SQLite for zero-setup development) |
| ORM | SQLAlchemy 2 via Flask-SQLAlchemy |
| Migrations | Flask-Migrate (Alembic) |
| Auth | Flask-JWT-Extended (access + refresh tokens) |
| Passwords | Flask-Bcrypt |
| Validation | Marshmallow |
| PDF | ReportLab |
| Tests | pytest (backend), Vitest + Testing Library (frontend) |

---

## Quick start

Two terminals. The backend runs on SQLite out of the box, so nothing needs to be
installed beyond Python and Node.

### 1. Backend

```bash
cd backend

python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env              # optional; sensible defaults are built in

flask --app app db upgrade        # create the tables
python seed.py                    # load demo data

python app.py                     # http://127.0.0.1:5000
```

Check it is alive: <http://127.0.0.1:5000/api/health>

### 2. Frontend

```bash
cd frontend

npm install
npm run dev                       # http://localhost:5173
```

The Vite dev server proxies `/api` to `http://127.0.0.1:5000`, so no CORS
configuration is needed while developing.

Open <http://localhost:5173> and sign in with one of the demo accounts below —
the login page has one-click buttons that fill the form for you.

---

## Switching to PostgreSQL

The application is database-agnostic through `DATABASE_URL`; SQLite is only the
default so the project runs immediately. To use PostgreSQL:

```bash
cd backend
./setup_postgres.sh               # creates the role, database and grants
```

The script prints the connection string. Put it in `backend/.env`:

```
DATABASE_URL=postgresql://insurance_user:insurance_pass@localhost:5432/insurance_db
```

Then rebuild the schema and reload the demo data:

```bash
flask --app app db upgrade
python seed.py
```

`/api/health` reports which engine is actually in use.

> The setup script needs `sudo` because on a default Ubuntu install the
> `postgres` superuser is only reachable through peer authentication. Override
> the defaults with `DB_NAME=… DB_USER=… DB_PASS=… ./setup_postgres.sh`.

---

## Demo accounts

`python seed.py` creates 6 users, 8 customers, 18 policies, 216 premium
instalments, 9 claims and some document records.

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@insurance.com` | `Admin@123` |
| Insurance agent | `priya.agent@insurance.com` | `Agent@123` |
| Insurance agent | `rahul.agent@insurance.com` | `Agent@123` |
| Customer | `amit.kumar@example.com` | `Customer@123` |
| Customer | `sneha.patel@example.com` | `Customer@123` |
| Customer | `vikram.singh@example.com` | `Customer@123` |

Re-seed from scratch at any time with `python seed.py --reset`.

> The seeded document rows are metadata only — no files exist on disk, so
> downloading one returns 404 until you upload a real file through the UI.

---

## Project structure

```
Project/
├── backend/
│   ├── app.py                  application factory, health check, root index
│   ├── config.py               env-driven config + production secret guard
│   ├── extensions.py           db, migrate, jwt, bcrypt, cors singletons
│   ├── seed.py                 demo data generator
│   ├── setup_postgres.sh       one-command PostgreSQL provisioning
│   ├── models/                 SQLAlchemy models (one file per table)
│   ├── schemas/                Marshmallow request/response schemas
│   ├── routes/                 blueprints: auth, users, customers, policies,
│   │                           claims, payments, documents, reports
│   ├── services/               report aggregation + ReportLab PDF builders
│   ├── middleware/             JWT loaders, RBAC decorators, error handlers
│   ├── utils/                  pagination, search, sort, dates, file uploads
│   ├── migrations/             Alembic migration history
│   ├── tests/                  pytest suite (56 tests)
│   ├── uploads/                uploaded files (git-ignored)
│   └── reports/                generated reports (git-ignored)
│
├── frontend/
│   ├── src/
│   │   ├── components/         UI kit, charts, route guard
│   │   ├── context/            AuthContext (session state)
│   │   ├── hooks/              usePaginatedList, useResource, useToast
│   │   ├── layouts/            dashboard shell with role-aware sidebar
│   │   ├── pages/              one file per screen
│   │   ├── services/           axios client + typed API wrappers
│   │   ├── test/               Vitest suite (21 tests)
│   │   └── utils/              currency, date and text formatting
│   ├── vercel.json             SPA rewrite rules for deployment
│   └── vite.config.js          dev server + /api proxy
│
├── docs/
│   └── insurance-api.postman_collection.json    47 requests, all endpoints
├── render.yaml                 backend + database deployment blueprint
└── README.md
```

---

## API reference

All endpoints are under `/api`. Everything except `/auth/login`,
`/auth/register` and `/api/health` requires an `Authorization: Bearer <token>`
header.

### Auth
| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Self-registration (creates a customer) |
| POST | `/auth/login` | public | Returns access + refresh tokens |
| POST | `/auth/refresh` | refresh token | New access token |
| GET | `/auth/me` | any | Current user |
| PUT | `/auth/me` | any | Update own name/phone |
| POST | `/auth/change-password` | any | Change own password |

### Customers
| Method | Endpoint | Who |
|---|---|---|
| GET | `/customers` | staff |
| POST | `/customers` | staff |
| GET | `/customers/:id` | staff, or the customer themselves |
| PUT | `/customers/:id` | staff (full), customer (contact fields) |
| DELETE | `/customers/:id` | admin (soft delete) |
| GET | `/customers/:id/history` | staff, or the customer themselves |

### Policies
| Method | Endpoint | Who |
|---|---|---|
| GET | `/policies` | any (customers see only their own) |
| POST | `/policies` | staff |
| GET | `/policies/:id` | owner or staff |
| PUT | `/policies/:id` | staff |
| POST | `/policies/:id/renew` | staff |
| POST | `/policies/:id/cancel` | staff |
| GET | `/policies/expiring?days=30` | any |
| GET | `/policies/:id/document` | owner or staff (PDF) |

### Claims
| Method | Endpoint | Who |
|---|---|---|
| GET | `/claims` | any (scoped) |
| POST | `/claims` | customer (own policies) or staff |
| GET | `/claims/:id` | owner or staff |
| POST | `/claims/:id/review` | staff |
| POST | `/claims/:id/assign` | admin |

### Premium payments
| Method | Endpoint | Who |
|---|---|---|
| GET | `/payments` | any (scoped) |
| POST | `/payments` | staff |
| GET | `/payments/:id` | owner or staff |
| POST | `/payments/:id/pay` | owner or staff |
| DELETE | `/payments/:id` | staff (unpaid only) |
| GET | `/payments/due?days=15` | any (scoped) |

### Documents
| Method | Endpoint | Who |
|---|---|---|
| GET | `/documents` | any (scoped) |
| POST | `/documents` | any (own records; multipart) |
| GET | `/documents/:id/download` | owner or staff |
| POST | `/documents/:id/verify` | staff |
| DELETE | `/documents/:id` | owner or staff |

### Reports
| Method | Endpoint | Who |
|---|---|---|
| GET | `/reports/dashboard?months=6` | staff |
| GET | `/reports/summary` | staff |
| GET | `/reports/policies` · `/claims` · `/premiums` · `/customers` | staff |
| GET | `/reports/monthly?months=6` | staff |
| GET | `/reports/export/pdf?months=6` | staff (PDF) |
| GET | `/reports/my-summary` | customer |

### Users
| Method | Endpoint | Who |
|---|---|---|
| GET | `/users` | admin |
| GET | `/users/agents` | staff |
| POST | `/users` | admin |
| PUT · DELETE | `/users/:id` | admin |

### Query conventions

List endpoints share the same parameters and envelope:

```
?page=1&per_page=10&search=term&sort=name&order=asc
```

```jsonc
{
  "items": [ /* … */ ],
  "meta": { "page": 1, "per_page": 10, "total": 42, "pages": 5,
            "has_next": true, "has_prev": false }
}
```

`per_page` is capped at 100. Validation failures return `422` with a `fields`
object keyed by field name; conflicts return `409`; permission failures `403`.

### Postman

Import `docs/insurance-api.postman_collection.json` — 47 requests covering every
endpoint. The three login requests save their tokens into collection variables
automatically, so run one of those first and the rest are authenticated.

---

## Roles and permissions

| Capability | Admin | Agent | Customer |
|---|:--:|:--:|:--:|
| Manage employee accounts | ✅ | — | — |
| Register / edit customers | ✅ | ✅ | own profile |
| Deactivate a customer | ✅ | — | — |
| Create / renew / cancel policies | ✅ | ✅ | — |
| View policies | all | all | own only |
| File a claim | ✅ | ✅ | own policies |
| Review / settle claims | ✅ | ✅ | — |
| Assign claims to agents | ✅ | — | — |
| Record premium payments | ✅ | ✅ | pay own |
| Verify documents | ✅ | ✅ | — |
| Upload documents | ✅ | ✅ | own only |
| Business reports | ✅ | ✅ | own summary |

Scoping is enforced server-side on every query, not just hidden in the UI — a
customer calling `/api/policies` directly receives only their own rows, and
requesting another customer's record returns `403`.

---

## Running the tests

### Backend — 56 tests

```bash
cd backend
source venv/bin/activate
pip install pytest
pytest tests -v
```

Each test runs against its own temporary SQLite database, so the suite never
touches development data. Coverage spans authentication, every role-permission
boundary, the policy and claim state machines, premium settlement rules, file
upload restrictions, report shapes, and pagination limits.

### Frontend — 21 tests

```bash
cd frontend
npm test
```

Page-level tests render each screen through the real `AuthProvider` and
`ProtectedRoute` with the API layer mocked, asserting both that the data appears
and that role-restricted controls stay hidden from the wrong roles.

---

## Database migrations

Schema changes are versioned with Flask-Migrate (Alembic):

```bash
cd backend
flask --app app db migrate -m "describe the change"   # generate
flask --app app db upgrade                            # apply
flask --app app db downgrade                          # roll back one step
flask --app app db history                            # view history
```

Always review the generated file in `migrations/versions/` before applying it —
autogenerate is a good first draft, not a finished migration.

---

## Deployment

### Backend → Render

`render.yaml` is a blueprint that provisions a PostgreSQL instance and a web
service. Point Render at the repository, and it will:

- install `backend/requirements.txt`,
- run `flask --app app db upgrade` on each deploy,
- serve with `gunicorn app:app`,
- generate strong `SECRET_KEY` and `JWT_SECRET_KEY` values,
- set `APP_ENV=production`, which makes start-up **refuse** to boot on
  development secrets.

Set `CORS_ORIGINS` to the deployed frontend URL once Vercel has assigned one.

### Frontend → Vercel

Import the repository with `frontend` as the root directory (`vercel.json`
already supplies the build command and the SPA rewrite so deep links survive a
refresh). Add one environment variable:

```
VITE_API_URL=https://your-backend.onrender.com/api
```

Then redeploy. After the first deploy, seed the production database once:

```bash
render exec --service insurance-api -- python seed.py
```

---

## Design notes

A few decisions worth explaining, since they are the kind of thing an
interviewer asks about:

**Database-agnostic by configuration.** `DATABASE_URL` selects the engine and
the models avoid engine-specific column types, so the same code runs on SQLite
locally and PostgreSQL in production. `postgres://` URLs (which Render and
Heroku still hand out) are rewritten to the `postgresql://` form SQLAlchemy 2
requires.

**Authorization lives in the query, not the template.** Every list endpoint
builds its query through a `_scoped_query()` helper that filters by the caller's
customer id unless they are staff. Hiding a button is a UX affordance; the
filter is the actual control.

**Status is derived, then persisted.** A policy's `expired` state and a
payment's `overdue` state are computed from dates on read and written back when
they change, so the database stays truthful without needing a scheduled job.
Adding Celery later would be an optimisation, not a correction.

**Money uses `Numeric`, never `Float`.** Premiums and claim amounts are exact
decimals in the database and are converted to floats only at the JSON boundary.

**Uploads are renamed, never trusted.** The original filename is kept for
display only; the file itself is stored under a UUID inside a per-customer
folder, and is served only through an authenticated route — the absolute path is
never exposed to the client.

**Chart colours follow one system.** Two-series charts use a fixed
categorical pair validated for colour-vision deficiency; single-series charts
use one hue so colour never implies a distinction that is not there; claim
outcomes use reserved status colours and always sit beside a text label, so
meaning never rests on colour alone.

**Fail fast on weak secrets.** With `APP_ENV=production`, the app refuses to
start if `SECRET_KEY` or `JWT_SECRET_KEY` is missing, left at its development
value, or shorter than the 32 bytes HS256 requires.
