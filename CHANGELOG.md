# Changelog

All notable changes to TrustBridge254. Versions follow [Semantic Versioning](https://semver.org/).

## [0.3.0] - 2026-12-11

Renting: requests, agreements and messages.

### Added

- Rental requests. A verified renter applies for a unit or books a vehicle. Owners and assigned agents approve, or decline with a reason the renter sees. One pending request per renter per unit or vehicle. Unanswered vehicle bookings expire after 24 hours.
- Self-drive checks: the driving licence is uploaded privately, must stay valid until the return day, and the driver must meet the vehicle's minimum age on the pick-up day.
- Server-side pricing, shown before applying: `GET /api/listings/{id}/quote` gives the move-in total of a unit or the weeks, days, driver and deposit of a hire, and says whether the dates are still free.
- Agreements. The owner drafts an agreement from an approved request, which holds the unit or vehicle for those dates. The wording is stored when it is drafted, so later edits to a listing never change it. Both sides sign by typing their name; each signature is recorded with its time and network address, and a PDF is saved. Unsigned agreements lapse after 72 hours.
- Handovers: move-in, move-out, pick-up and return records with odometer, fuel, photos and deposit deductions, confirmed by the renter. Confirming the closing record ends the agreement.
- Notice on a tenancy that respects the agreement's notice period, and cancellation before the start under the agreement's flexible, moderate or strict policy.
- Messages between renters and owners, one thread per listing, with unread counts. Phone numbers and email addresses typed in a message are hidden until the two people have an agreement.
- Web app screens: apply and book wizards with a live fee summary, My rentals, the owner's request queue with a decision panel, the read-and-sign agreement page, handover records, notice and cancellation dialogs, and a messages inbox.
- `flask expire-stale` closes lapsed requests and agreements. `flask activate-agreement` activates a signed agreement without a payment, for local testing only.
- Concurrency tests that release two requests at the same moment and check that exactly one wins.
- The API refuses to start when a file in `app/resources` defines no blueprint.
- Postman collection extended to the Gate 3 flow: 86 requests and 178 checks.

### Changed

- Dialogs no longer pull focus away from a field while you type in it.

### Database

- Migration 0006: driver birth date and licence expiry on rental requests.
- Migration 0007: the agreed wording stored on each agreement.
- Migration 0008: conversations and messages.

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
