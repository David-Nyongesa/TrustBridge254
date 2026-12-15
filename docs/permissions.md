# Permissions

Every account has one role. Each role is a Python class in `backend/app/models/user.py` that sets
permission flags; the API checks those flags, never the role name.

| Flag | Admin | Landlord | Vehicle owner | Agent | Renter |
| --- | :-: | :-: | :-: | :-: | :-: |
| `can_manage_users` | ✓ | | | | |
| `can_review_listings` | ✓ | | | | |
| `can_list_properties` | | ✓ | | | |
| `can_list_vehicles` | | | ✓ | | |
| `can_manage_for_landlords` | | | | ✓ | |
| `can_rent` | | ✓ | ✓ | | ✓ |
| `can_submit_identity` | | ✓ | ✓ | ✓ | ✓ |

## Endpoints

✓ allowed · — refused with `403` · **own** allowed only for the listing's owner, or for the agent
the landlord assigned to that property. On a rental request or an agreement, **own** means the renter
who made it, or the owner or assigned agent of the listing it concerns. Only the owner and the
renter can sign. On a conversation, **own** means the enquiring renter, the listing's owner, or
its assigned agent. Requests without a valid token get `401`.

| Method | Endpoint | Admin | Landlord | Vehicle owner | Agent | Renter |
| --- | --- | :-: | :-: | :-: | :-: | :-: |
| GET | `/api/me` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PATCH | `/api/me` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/api/me/password` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/api/me/notifications` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/api/me/notifications/read` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/api/me/identity` | — | ✓ | ✓ | ✓ | ✓ |
| POST | `/api/me/identity` | — | ✓ | ✓ | ✓ | ✓ |
| GET | `/api/properties` | — | ✓ | — | ✓ | — |
| POST | `/api/properties` | — | ✓ | — | — | — |
| GET | `/api/properties/{id}` | — | own | — | own | — |
| PATCH | `/api/properties/{id}` | — | own | — | own | — |
| POST | `/api/properties/{id}/units` | — | own | — | own | — |
| PATCH | `/api/properties/{id}/units/{unit_id}` | — | own | — | own | — |
| DELETE | `/api/properties/{id}/units/{unit_id}` | — | own | — | own | — |
| GET | `/api/vehicles` | — | — | ✓ | — | — |
| POST | `/api/vehicles` | — | — | ✓ | — | — |
| GET | `/api/vehicles/{id}` | — | — | own | — | — |
| PATCH | `/api/vehicles/{id}` | — | — | own | — | — |
| POST | `/api/uploads/insurance` | — | — | ✓ | — | — |
| POST | `/api/listings/{id}/photos` | — | own | own | own | — |
| PATCH | `/api/listings/{id}/photos/{photo_id}` | — | own | own | own | — |
| DELETE | `/api/listings/{id}/photos/{photo_id}` | — | own | own | own | — |
| POST | `/api/listings/{id}/submit` | — | own | own | own | — |
| POST | `/api/listings/{id}/pause` | — | own | own | own | — |
| POST | `/api/listings/{id}/resume` | — | own | own | own | — |
| POST | `/api/listings/{id}/archive` | — | own | own | own | — |
| POST | `/api/uploads/licence` | — | ✓ | ✓ | — | ✓ |
| POST | `/api/rental-requests` | — | ✓ | ✓ | — | ✓ |
| GET | `/api/me/rental-requests` | — | ✓ | ✓ | — | ✓ |
| GET | `/api/owner/rental-requests` | — | ✓ | ✓ | ✓ | — |
| GET | `/api/rental-requests/{request_id}` | — | own | own | own | own |
| POST | `/api/rental-requests/{request_id}/approve` | — | own | own | own | — |
| POST | `/api/rental-requests/{request_id}/reject` | — | own | own | own | — |
| POST | `/api/rental-requests/{request_id}/withdraw` | — | own | own | — | own |
| POST | `/api/rental-requests/{request_id}/agreement` | — | own | own | own | — |
| GET | `/api/me/agreements` | — | ✓ | ✓ | — | ✓ |
| GET | `/api/owner/agreements` | — | ✓ | ✓ | ✓ | — |
| GET | `/api/agreements/{agreement_id}` | — | own | own | own | own |
| GET | `/api/agreements/{agreement_id}/pdf` | — | own | own | own | own |
| POST | `/api/agreements/{agreement_id}/sign` | — | own | own | — | own |
| POST | `/api/uploads/handover-photo` | — | ✓ | ✓ | ✓ | — |
| GET | `/api/agreements/{agreement_id}/handovers` | — | own | own | own | own |
| POST | `/api/agreements/{agreement_id}/handovers` | — | own | own | own | — |
| POST | `/api/agreements/{agreement_id}/handovers/{stage}/confirm` | — | own | own | — | own |
| POST | `/api/agreements/{agreement_id}/notice` | — | own | own | — | own |
| GET | `/api/agreements/{agreement_id}/cancellation` | — | own | own | — | own |
| POST | `/api/agreements/{agreement_id}/cancel` | — | own | own | — | own |
| POST | `/api/conversations` | — | ✓ | ✓ | — | ✓ |
| GET | `/api/conversations` | — | ✓ | ✓ | ✓ | ✓ |
| GET | `/api/conversations/unread-count` | — | ✓ | ✓ | ✓ | ✓ |
| GET | `/api/conversations/{conversation_id}` | — | own | own | own | own |
| POST | `/api/conversations/{conversation_id}/messages` | — | own | own | own | own |
| POST | `/api/conversations/{conversation_id}/read` | — | own | own | own | own |
| GET | `/api/admin/users` | ✓ | — | — | — | — |
| POST | `/api/admin/users/{id}/suspend` | ✓ | — | — | — | — |
| POST | `/api/admin/users/{id}/reinstate` | ✓ | — | — | — | — |
| GET | `/api/admin/identity-checks` | ✓ | — | — | — | — |
| POST | `/api/admin/identity-checks/{id}/approve` | ✓ | — | — | — | — |
| POST | `/api/admin/identity-checks/{id}/reject` | ✓ | — | — | — | — |
| GET | `/api/admin/listings` | ✓ | — | — | — | — |
| POST | `/api/admin/listings/{id}/approve` | ✓ | — | — | — | — |
| POST | `/api/admin/listings/{id}/reject` | ✓ | — | — | — | — |

Registration, sign-in, search (`GET /api/listings`, `GET /api/listings/{id}`,
`GET /api/listings/{id}/availability`, `GET /api/listings/{id}/quote`) and `GET /api/counties` need no account.

`backend/tests/test_permission_matrix.py` reads this table and checks every row against the API.
