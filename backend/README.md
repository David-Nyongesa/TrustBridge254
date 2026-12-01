# TrustBridge254 API

The Flask REST API behind TrustBridge254. It serves JSON under `/api` and documents itself with
OpenAPI at `/api/docs`.

## Requirements

- Python 3.12
- PostgreSQL 16 (the migrations enable the `btree_gist` extension)
- A [Cloudinary](https://cloudinary.com) account for photo and document uploads

## Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Create a database user and two databases:

```bash
psql -U postgres -c "CREATE USER trustbridge WITH PASSWORD 'trustbridge' CREATEDB;"
psql -U postgres -c "CREATE DATABASE trustbridge_dev OWNER trustbridge;"
psql -U postgres -c "CREATE DATABASE trustbridge_test OWNER trustbridge;"
```

Apply the migrations, which also load the 47 counties and the starting commission and tax rates.
Then create the first administrator:

```bash
flask db upgrade
flask create-admin
```

## Run

```bash
flask run --debug
```

- Health check: http://localhost:5000/api/health
- API reference: http://localhost:5000/api/docs

With `MESSAGING_BACKEND=console`, verification codes and links are printed in the terminal that runs
the API.

## Configuration

Set these in `.env`. Only `SECRET_KEY` and `DATABASE_URL` matter for a first run.

| Variable                  | Default                 | Purpose                                                         |
| ------------------------- | ----------------------- | --------------------------------------------------------------- |
| `SECRET_KEY`              | development value       | Signs tokens and links. Use a long random value in production.  |
| `JWT_SECRET_KEY`          | `SECRET_KEY`            | Separate key for access and refresh tokens.                     |
| `DATABASE_URL`            | local `trustbridge_dev` | PostgreSQL connection string.                                   |
| `TEST_DATABASE_URL`       | local `trustbridge_test`| Database the tests use. It is wiped on every run.               |
| `CORS_ORIGINS`            | `http://localhost:5173` | Comma-separated web app origins.                                |
| `FRONTEND_URL`            | `http://localhost:5173` | Base of links in verification and reset messages.              |
| `CLOUDINARY_URL`          | empty                   | `cloudinary://KEY:SECRET@CLOUD`. Uploads return 503 without it. |
| `MESSAGING_BACKEND`       | `console`               | `console` prints SMS and email; `memory` is used by tests.      |
| `RATELIMIT_STORAGE_URI`   | `memory://`             | Use Redis (`redis://…`) when running several workers.           |
| `RATELIMIT_ENABLED`       | `1`                     | Set to `0` only for repeated local API test runs.               |
| `BEHIND_PROXY`            | `0`                     | Set to `1` behind a proxy such as Render so client IPs are right. |
| `DEV_OUTBOX`              | `0`                     | Local testing only: serves sent messages at `/api/dev/outbox`.  |

## API overview

| Area      | Endpoints                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------- |
| Auth      | `POST /api/auth/register`, `verify-email`, `verify-phone`, `verify/resend`, `login`, `login/verify`, `refresh`, `logout`, `password/forgot`, `password/reset` |
| Profile   | `GET`/`PATCH /api/me`, `POST /api/me/password`, `GET`/`POST /api/me/identity`                  |
| Owners    | `/api/properties`, `/api/properties/{id}/units`, `/api/vehicles`, `/api/uploads/insurance`     |
| Listings  | `POST /api/listings/{id}/submit`, `pause`, `resume`, `archive`, `/api/listings/{id}/photos`    |
| Public    | `GET /api/listings`, `GET /api/listings/{id}`, `GET /api/listings/{id}/availability`, `GET /api/counties` |
| Admin     | `/api/admin/users`, `/api/admin/identity-checks`, `/api/admin/listings`                        |

Who may call what is listed in [../docs/permissions.md](../docs/permissions.md). Every error has
the same shape:

```json
{ "error": { "code": 409, "message": "Unit A4 already exists in this property.", "details": {} } }
```

## Tests and code quality

```bash
pytest               # tests with coverage (fails below 60%)
ruff check .         # lint
ruff format .        # format
```

## Database changes

```bash
flask db migrate -m "describe the change"
flask db upgrade
flask db check       # confirms the models and migrations match
```

Update [../docs/ERD.md](../docs/ERD.md) in the same pull request.

## Project structure

```
app/
├── __init__.py      app factory; registers every blueprint in resources/
├── config.py        settings read from the environment
├── models/          SQLAlchemy models (one class per role on a shared users table)
├── schemas/         marshmallow request and response schemas
├── resources/       API endpoints, one blueprint per file
├── services/        business logic: codes, messaging, storage, listings, search, audit
├── permissions.py   role-flag checks and listing ownership
├── security.py      JWT callbacks, token issue and revocation
└── cli.py           flask create-admin
migrations/          Alembic migrations
tests/               pytest suite
```
