# TrustBridge254 — database (ERD)

26 tables, matching the SQLAlchemy models in `backend/app/models`. Update this file in the same pull request as any model change.

Key rules enforced by PostgreSQL:

- `availability_blocks`: two active holds on the same vehicle or unit can never overlap (exclusion constraints `no_double_booking_vehicle` and `no_double_booking_unit`).
- `payments.mpesa_receipt` and `payments.checkout_request_id` are unique; `mpesa_callbacks` stores each STK and C2B callback once.
- `invoices`: one rent invoice per agreement per period; `amount_paid` never exceeds `total`.
- `rental_requests`: one pending request per renter per unit or vehicle. A self-drive hire carries the driver's licence expiry and birth date so the API can check the licence and the vehicle's minimum age.
- `agreements`: cannot be active until both parties have signed. The agreed wording is stored in `terms` when the agreement is drafted, so later changes to a listing never alter a signed agreement.
- `conversations`: one thread per listing and enquirer (`uq_conversations_listing_renter`). Message text is stored as typed; phone numbers and emails are hidden when it is shown, until the two people have an agreement.
- `ledger_entries`: each line is a debit or a credit, never both.
- `listings.latitude` and `listings.longitude` are optional and set together; the API accepts only points inside Kenya.
- `revoked_tokens`: a signed-out token's ID is stored until the token would have expired; raising `users.session_version` ends every session of that user at once.

```mermaid
erDiagram
  RENTAL_REQUESTS ||--o{ AGREEMENTS : "request_id"
  UNITS ||--o{ AGREEMENTS : "unit_id"
  LISTINGS ||--o{ AGREEMENTS : "listing_id"
  USERS ||--o{ CONVERSATIONS : "renter_id"
  USERS ||--o{ CONVERSATIONS : "owner_id"
  USERS ||--o{ MESSAGES : "sender_id"
  LISTINGS ||--o{ CONVERSATIONS : "listing_id"
  CONVERSATIONS ||--o{ MESSAGES : "conversation_id"
  USERS ||--o{ AGREEMENTS : "renter_id"
  USERS ||--o{ AGREEMENTS : "owner_id"
  USERS ||--o{ AUDIT_LOGS : "actor_id"
  UNITS ||--o{ AVAILABILITY_BLOCKS : "unit_id"
  LISTINGS ||--o{ AVAILABILITY_BLOCKS : "listing_id"
  AGREEMENTS ||--o{ AVAILABILITY_BLOCKS : "agreement_id"
  AGREEMENTS ||--o{ HANDOVERS : "agreement_id"
  USERS ||--o{ HANDOVERS : "recorded_by"
  USERS ||--o{ IDENTITY_CHECKS : "user_id"
  USERS ||--o{ IDENTITY_CHECKS : "reviewed_by"
  INVOICES ||--o{ INVOICE_LINES : "invoice_id"
  AGREEMENTS ||--o{ INVOICES : "agreement_id"
  USERS ||--o{ INVOICES : "owner_id"
  USERS ||--o{ INVOICES : "renter_id"
  PAYMENTS ||--o{ LEDGER_ENTRIES : "payment_id"
  PAYOUTS ||--o{ LEDGER_ENTRIES : "payout_id"
  USERS ||--o{ LEDGER_ENTRIES : "user_id"
  LISTINGS ||--o{ LISTING_PHOTOS : "listing_id"
  USERS ||--o{ LISTINGS : "reviewed_by"
  USERS ||--o{ LISTINGS : "owner_id"
  USERS ||--o{ LISTINGS : "agent_id"
  COUNTIES ||--o{ LISTINGS : "county_id"
  PAYMENTS ||--o{ MPESA_CALLBACKS : "payment_id"
  USERS ||--o{ NOTIFICATIONS : "user_id"
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "payment_id"
  INVOICES ||--o{ PAYMENT_ALLOCATIONS : "invoice_id"
  USERS ||--o{ PAYMENTS : "recorded_by"
  AGREEMENTS ||--o{ PAYMENTS : "agreement_id"
  USERS ||--o{ PAYMENTS : "renter_id"
  USERS ||--o{ PAYOUTS : "approved_by"
  USERS ||--o{ PAYOUTS : "owner_id"
  UNITS ||--o{ RENTAL_REQUESTS : "unit_id"
  USERS ||--o{ RENTAL_REQUESTS : "renter_id"
  LISTINGS ||--o{ RENTAL_REQUESTS : "listing_id"
  USERS ||--o{ RENTAL_REQUESTS : "decided_by"
  USERS ||--o{ REVOKED_TOKENS : "user_id"
  USERS ||--o{ TICKET_UPDATES : "author_id"
  TICKETS ||--o{ TICKET_UPDATES : "ticket_id"
  LISTINGS ||--o{ TICKETS : "listing_id"
  USERS ||--o{ TICKETS : "against_user_id"
  USERS ||--o{ TICKETS : "raised_by"
  AGREEMENTS ||--o{ TICKETS : "agreement_id"
  USERS ||--o{ TICKETS : "assigned_to"
  LISTINGS ||--o{ UNITS : "listing_id"
  LISTINGS ||--o{ VEHICLES : "listing_id"
  AGREEMENTS {
    integer id PK
    string number UK
    string kind
    integer request_id FK
    integer listing_id FK
    integer unit_id FK
    integer owner_id FK
    integer renter_id FK
    string billing_cycle
    numeric rate
    string status
  }
  AUDIT_LOGS {
    integer id PK
    integer actor_id FK
  }
  AVAILABILITY_BLOCKS {
    integer id PK
    integer listing_id FK
    integer unit_id FK
    string kind
    integer agreement_id FK
    tstzrange period
  }
  COUNTIES {
    smallinteger id PK
  }
  HANDOVERS {
    integer id PK
    integer agreement_id FK
    string stage
    integer recorded_by FK
  }
  IDENTITY_CHECKS {
    integer id PK
    integer user_id FK
    string status
    integer reviewed_by FK
  }
  INVOICE_LINES {
    integer id PK
    integer invoice_id FK
    string line_type
    numeric amount
  }
  INVOICES {
    integer id PK
    string number UK
    integer agreement_id FK
    integer renter_id FK
    integer owner_id FK
    string kind
    string status
    numeric total
  }
  LEDGER_ENTRIES {
    integer id PK
    string journal_id
    string account
    integer user_id FK
    integer payment_id FK
    integer payout_id FK
  }
  LISTING_PHOTOS {
    integer id PK
    integer listing_id FK
  }
  LISTINGS {
    integer id PK
    integer owner_id FK
    integer agent_id FK
    string category
    smallinteger county_id FK
    numeric latitude
    numeric longitude
    string status
    integer reviewed_by FK
  }
  MPESA_CALLBACKS {
    integer id PK
    string kind
    string checkout_request_id
    string mpesa_receipt
    integer payment_id FK
  }
  CONVERSATIONS {
    integer id PK
    integer listing_id FK
    integer renter_id FK
    integer owner_id FK
    timestamptz last_message_at
  }
  MESSAGES {
    integer id PK
    integer conversation_id FK
    integer sender_id FK
    text body
    timestamptz read_at
  }
  NOTIFICATIONS {
    integer id PK
    integer user_id FK
    string kind
  }
  PAYMENT_ALLOCATIONS {
    integer id PK
    integer payment_id FK
    integer invoice_id FK
    numeric amount
  }
  PAYMENTS {
    integer id PK
    integer renter_id FK
    integer agreement_id FK
    numeric amount
    string status
    string mpesa_receipt UK
    string checkout_request_id UK
    string phone
    integer recorded_by FK
  }
  PAYOUTS {
    integer id PK
    integer owner_id FK
    numeric amount
    string phone
    string status
    string mpesa_receipt UK
    integer approved_by FK
  }
  RATES {
    integer id PK
    string code
  }
  RENTAL_REQUESTS {
    integer id PK
    string kind
    integer listing_id FK
    integer unit_id FK
    integer renter_id FK
    date licence_expires_on
    date driver_birth_date
    string status
    integer decided_by FK
  }
  TICKET_UPDATES {
    integer id PK
    integer ticket_id FK
    integer author_id FK
    string kind
  }
  TICKETS {
    integer id PK
    string number UK
    string kind
    string category
    integer listing_id FK
    integer agreement_id FK
    integer raised_by FK
    integer against_user_id FK
    integer assigned_to FK
    string status
  }
  REVOKED_TOKENS {
    integer id PK
    string jti UK
    integer user_id FK
    datetime expires_at
  }
  UNITS {
    integer id PK
    integer listing_id FK
    string code
    numeric monthly_rent
    string status
    string paybill_ref UK
  }
  USERS {
    integer id PK
    string email UK
    string phone UK
    string role
    string kyc_status
    integer session_version
  }
  VEHICLES {
    integer listing_id PK
    string registration_no UK
    numeric daily_rate
  }
```
