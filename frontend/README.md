# TrustBridge254 web app

The React web app for TrustBridge254: public search, listing pages, owner dashboards and
administration. It talks to the API in [`../backend`](../backend/README.md).

## Features

- Search that updates as you type, with filter chips, sorting, and grid, list and map views
  (Leaflet with OpenStreetMap tiles, price pins linked to the result cards).
- Listing pages with a photo mosaic and full-screen lightbox, a unit picker with the rent
  breakdown, a vehicle date-range picker that prices the hire, and a location map.
- A shortlist and recently viewed listings kept on the device, with side-by-side comparison.
- Owner tools: a step-by-step listing wizard with a map pin, photo uploads with progress and
  drag-to-reorder, and a listings dashboard.
- Admin consoles for listing review, identity checks and users, with J and K to move through
  queues.
- A command palette (Ctrl K or ⌘K) for pages, actions and listings; light and dark themes;
  notifications; toasts; and a tab bar on phones.

## Requirements

- Node.js 20 or later
- The API running locally

## Setup and run

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:5173. `VITE_API_URL` in `.env.local` points the app at the API
(default `http://localhost:5000`).

## Scripts

| Command                 | Purpose                            |
| ----------------------- | ---------------------------------- |
| `npm run dev`           | Development server with hot reload |
| `npm test`              | Run the tests once                 |
| `npm run test:coverage` | Tests with a coverage report       |
| `npm run lint`          | Lint with oxlint                   |
| `npm run format`        | Format with Prettier               |
| `npm run build`         | Production build in `dist/`        |

## Screens

| Path                                                                | Who                               |
| ------------------------------------------------------------------- | --------------------------------- |
| `/`, `/houses`, `/vehicles`, `/listings/:id`, `/saved`              | Everyone                          |
| `/register`, `/verify`, `/sign-in`, `/forgot-password`              | Visitors                          |
| `/account`, `/account/profile`                                      | Signed-in users                   |
| `/account/identity`                                                 | Everyone except administrators    |
| `/account/listings`, `/account/properties/…`, `/account/vehicles/…` | Landlords, agents, vehicle owners |
| `/admin/listings`, `/admin/identity`, `/admin/users`                | Administrators                    |

## Project structure

```
src/
├── api/          fetch client (adds the token, refreshes it once on 401) and session storage
├── store/        Redux store: app status and the signed-in user
├── components/   layouts, route guards, UI kit (ui.jsx), maps and listing components
├── hooks/        forms, data loading, debouncing, countdowns
├── lib/          theme, toasts, navigation, shortlist and recently viewed stores
├── pages/        public, auth, account, owner and admin screens
├── utils/        KES, date and Nairobi-time formatting, hire estimates, labels
└── test/         Vitest and Testing Library tests
```

## Theme

`src/index.css` defines semantic colour tokens (`canvas`, `surface`, `ink`, `heading`, `muted`,
`line`, `primary` and more) that switch when `.dark` is on the root element. The theme follows
the system setting until the user picks one, and a small script in `index.html` applies it
before the app loads so there is no flash.

## Brand

The colours are defined once in `src/index.css`. Royal blue `#0B1E5B` carries headings and
navigation. Gold `#D4A72C` marks the main action on a screen, with royal text on it. White and mist
`#F7F8FC` are the surfaces. Gold is never used for text on white; deep gold `#8A6A12` is used
instead.
