# TrustBridge254

Rent a home or a ride anywhere in Kenya. TrustBridge254 is a rental marketplace where verified
landlords list houses and flats, vehicle owners hire out cars and motorcycles, and renters see every
fee before they commit.

## Features

Version 0.3.0 adds renting, on top of accounts and listings:

- **Accounts.** Renters, landlords, vehicle owners and agents sign up with privacy consent. They confirm their email by link and their phone by SMS code.
- **Sign-in.** Sign-in takes a password plus a one-time code. Sessions renew quietly. A password reset signs the account out on every device.
- **Identity checks.** ID and selfie uploads are stored privately and reviewed by an administrator.
- **Property listings.** Owners add a property in a guided wizard and drop a pin on a map. Each unit has rent, deposit and service charge, plus its own M-Pesa account reference.
- **Car and motorcycle listings.** Owners record insurance details. A vehicle whose insurance has expired never appears in search.
- **Listing review.** Every listing is reviewed before it goes live. Each admin decision is written to an audit log.
- **Search.** Results update as visitors type and filter by county, town, price and bedrooms, in a grid, a list or on a map with price pins.
- **Listing pages.** A photo gallery, the full fee breakdown for each unit, a map with directions, and for vehicles a date picker that prices the hire around existing bookings.
- **Shortlist.** Visitors save listings on their device and compare them side by side.
- **Requests.** A verified renter applies for a unit or books a vehicle, and the full price is shown first. Owners approve or decline with a reason, and an unanswered vehicle booking expires after 24 hours.
- **Agreements.** The owner drafts an agreement and the unit or vehicle is held for those dates. Both sides sign by typing their name, and a PDF copy is saved. An agreement nobody finishes signing lapses after 72 hours.
- **Handovers and notice.** Move-in, move-out, pick-up and return records are confirmed by the renter. Notice on a tenancy follows the agreement's notice period, and cancelling follows its stored policy.
- **Messages.** Renters and owners write to each other from a listing. Phone numbers and email addresses typed in a message stay hidden until the two have an agreement.
- **Web app.** Light and dark themes, a command palette (Ctrl K or ⌘K) that also finds listings, in-app notifications, and a tab bar on phones.

Next releases add M-Pesa payments, payouts, and compliance reporting.

## Tech stack

| Layer    | Tools                                                                     |
| -------- | ------------------------------------------------------------------------- |
| API      | Python 3.12, Flask, flask-smorest (OpenAPI), SQLAlchemy 2, Flask-Migrate |
| Auth     | Flask-JWT-Extended, one-time codes, Flask-Limiter                        |
| Database | PostgreSQL 16                                                             |
| Files    | Cloudinary                                                                |
| Web app  | React 19, Vite, Redux Toolkit, React Router, Tailwind CSS 4, Leaflet      |
| Quality  | pytest, Ruff, Vitest, Testing Library, oxlint, Prettier, GitHub Actions  |

## Repository layout

```
backend/    Flask API, migrations and tests
frontend/   React web app
docs/       Database diagram, permission matrix and Postman collection
```

## Getting started

You need Python 3.12, Node.js 20 and PostgreSQL 16.

1. Start the API: see [backend/README.md](backend/README.md).
2. Start the web app: see [frontend/README.md](frontend/README.md).
3. Open http://localhost:5173.

API reference: http://localhost:5000/api/docs (Swagger UI).

## Testing

| What        | Command                                                         |
| ----------- | --------------------------------------------------------------- |
| API         | `cd backend && pytest`                                          |
| Web app     | `cd frontend && npm test`                                       |
| End to end  | Postman collection in [docs/postman](docs/postman/README.md)    |

GitHub Actions runs linting, formatting, migrations and both test suites on every pull request.

## Documentation

- [Permission matrix](docs/permissions.md): what each role may do. The tests check every row.
- [Database diagram](docs/ERD.md)
- [Postman collection](docs/postman/README.md)
- [Changelog](CHANGELOG.md)

## Built for Kenya

- Phone numbers are stored as `2547…` or `2541…`.
- Money is in KES, and times are shown in East Africa Time.
- Consent is recorded under the Data Protection Act, 2019.
- Vehicles need valid insurance to be listed.

## Contributing

- `main` holds released versions; `development` collects finished work.
- Branch from `development` as `feature/TB-xx-short-name`, or `fix/`, `chore/`, `docs/`, `test/`.
- Write commit messages in [Conventional Commits](https://www.conventionalcommits.org/) style, for example `feat: add vehicle form`.
- Open a pull request into `development`. Both CI checks must pass before it can be merged.
