# TrustBridge254

A Kenyan rental marketplace: landlords let houses and apartments, vehicle owners hire out cars and
motorcycles, and renters find, book and pay by M-Pesa in one place.
Flask API + React app in one repository.

| Folder | What it is | How to run it |
|---|---|---|
| `backend/` | Flask REST API, PostgreSQL, Swagger docs | see [backend/README.md](backend/README.md) |
| `frontend/` | React app (Vite, Redux Toolkit, Tailwind) | see [frontend/README.md](frontend/README.md) |
| `docs/` | Database diagram and project documents | [docs/ERD.md](docs/ERD.md) |

## Plan

15 days, five 3-day sprints, each ending at a milestone gate and a tagged release:

| Sprint | Days | Goal | Release |
|---|---|---|---|
| S1 | 1–3 | Blueprint and foundation | v0.1.0 |
| S2 | 4–6 | Accounts and listings | v0.2.0 |
| S3 | 7–9 | Rental lifecycle | v0.3.0 |
| S4 | 10–12 | Payments and operations | v0.4.0 |
| S5 | 13–15 | Compliance, hardening and launch | v1.0.0 |

## How work is done (Gitflow)

- `main` = what is released at each milestone gate. Never push to it directly.
- `development` = where finished work is merged.
- One branch per backlog card, made from `development`: `feature/TB-xx-short-name`
  (`chore/`, `ci/`, `docs/`, `test/` for non-feature work).
- Commit messages: `feat: add vehicle form`, `fix: reject past move-in dates`, `test: ...`, `docs: ...`
- Open a pull request into `development`. CI must pass before it can be merged.
- No work starts without an issue on the TrustBridge254 project board.
