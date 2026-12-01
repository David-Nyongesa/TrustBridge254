# Changelog

All notable changes to TrustBridge254. Versions follow [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-03

Accounts and listings.

### Added

- Registration for renters, landlords, vehicle owners and agents, with privacy consent, email link and SMS code verification.
- Two-step sign-in: password, then a one-time code by SMS or email. Uses JWT access and refresh tokens.
- Token refresh with rotation and sign-out that revokes tokens.
- Password reset by email or SMS, which signs out every device.
- Rate limits on sign-in, codes and password reset.
- Profile editing, including the M-Pesa payout number and password change.
- Role permissions enforced by role flags, and a permission matrix that the tests check.
- Identity verification: ID and selfie uploads stored privately, plus an admin review queue.
- Admin user search, suspension and reinstatement, with every decision written to the audit log.
- Properties and units API: 47 counties, unique unit codes, an M-Pesa account reference per unit, an optional map position, and publish, pause and archive states.
- Vehicles API: Kenyan registration format, unique registrations, required insurance details and certificate upload.
- Photo uploads to Cloudinary: type and size checks, resize to 1600 px, one cover photo per listing.
- Listing review queue with pre-publish checks.
- In-app notifications: the latest 20 with an unread count, and marking them read.
- Public search with filters, sorting and 12 results per page; results carry the map position.
- Listing pages with a fee breakdown and a 60-day availability calendar.
- Web app screens for all of the above: a step-by-step listing wizard with a map pin, photo uploads with progress and drag-to-reorder, search that updates as you type with grid, list and map views, a photo gallery, a hire estimate from chosen dates, and a shortlist with side-by-side comparison.
- Light and dark themes, a command palette (Ctrl K or ⌘K) that searches pages and listings, toasts, and a phone tab bar.
- `flask create-admin` command.
- Postman collection covering the Gate 2 flow.

### Fixed

- Signing in within 60 seconds of confirming a phone number is no longer refused.

## [0.1.0] - 2026-11-30

Foundation.

### Added

- Flask API with health check, Swagger docs and one JSON error format.
- PostgreSQL schema of 23 tables, with double-booking and payment idempotency constraints.
- React app shell in the royal blue, gold and white brand.
- CI for both apps.
