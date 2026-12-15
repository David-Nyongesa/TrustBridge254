export const ROLE_LABELS = {
  admin: "Administrator",
  landlord: "Landlord",
  vehicle_owner: "Vehicle owner",
  agent: "Agent",
  renter: "Renter",
};

export const SIGN_UP_ROLES = [
  { value: "renter", label: "Renter", hint: "Rent a home or hire a vehicle" },
  { value: "landlord", label: "Landlord", hint: "List houses, flats and units" },
  { value: "vehicle_owner", label: "Vehicle owner", hint: "Hire out cars or motorcycles" },
  { value: "agent", label: "Agent", hint: "Manage property for landlords" },
];

export const KYC_LABELS = {
  not_started: "Identity not verified",
  pending: "Identity check pending",
  verified: "Identity verified",
  rejected: "Identity check rejected",
};

export const LISTING_STATUS = {
  draft: { label: "Draft", tone: "muted" },
  pending_review: { label: "Pending review", tone: "gold" },
  active: { label: "Live", tone: "ok" },
  paused: { label: "Paused", tone: "royal" },
  rejected: { label: "Needs changes", tone: "danger" },
  archived: { label: "Archived", tone: "muted" },
};

export const UNIT_TYPES = {
  single_room: "Single room",
  bedsitter: "Bedsitter",
  studio: "Studio",
  "1br": "1 bedroom",
  "2br": "2 bedrooms",
  "3br": "3 bedrooms",
  "4br_plus": "4+ bedrooms",
  maisonette: "Maisonette",
  bungalow: "Bungalow",
  office: "Office",
  shop: "Shop",
  warehouse: "Warehouse",
  other: "Other",
};

export const UNIT_STATUS = {
  vacant: { label: "Vacant", tone: "ok" },
  reserved: { label: "Reserved", tone: "gold" },
  occupied: { label: "Occupied", tone: "royal" },
  unavailable: { label: "Unavailable", tone: "muted" },
};

export const REQUEST_STATUS = {
  pending: { label: "Waiting for the owner", tone: "gold" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Declined", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "muted" },
  expired: { label: "Expired", tone: "muted" },
};

export const AGREEMENT_STATUS = {
  awaiting_signature: { label: "Awaiting signatures", tone: "gold" },
  awaiting_payment: { label: "Awaiting payment", tone: "royal" },
  active: { label: "Active", tone: "ok" },
  notice_given: { label: "Notice given", tone: "gold" },
  ended: { label: "Ended", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "danger" },
  expired: { label: "Lapsed", tone: "muted" },
};

export const HANDOVER_LABELS = {
  move_in: "Move-in record",
  move_out: "Move-out record",
  pickup: "Pick-up checklist",
  return: "Return checklist",
};

export const POLICY_LABELS = {
  flexible: "Flexible",
  moderate: "Moderate",
  strict: "Strict",
};
