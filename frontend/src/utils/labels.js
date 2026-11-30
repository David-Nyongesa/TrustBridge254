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
