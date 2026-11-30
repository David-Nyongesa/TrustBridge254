import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LANDLORD, renderAt, signIn, userWith } from "./helpers";

// Leaflet needs a real browser; the picker is replaced by a button that drops a pin.
vi.mock("../components/maps/LocationPicker", () => ({
  default: ({ value, onChange }) => (
    <button type="button" onClick={() => onChange({ latitude: -1.2676, longitude: 36.8108 })}>
      {value ? `Pin at ${value.latitude}, ${value.longitude}` : "Drop test pin"}
    </button>
  ),
}));

const COUNTIES = [
  { id: 1, name: "Mombasa" },
  { id: 47, name: "Nairobi" },
];

const UNIT = {
  id: 11,
  code: "B1",
  unit_type: "2br",
  bedrooms: 2,
  bathrooms: 1,
  monthly_rent: "55000.00",
  deposit: "55000.00",
  service_charge: "3000.00",
  status: "vacant",
  paybill_ref: "U1A2B3C4",
};

const PROPERTY = {
  id: 5,
  category: "property",
  title: "Riverside Court, Westlands",
  description: null,
  county: { id: 47, name: "Nairobi" },
  town: "Nairobi",
  neighbourhood: "Westlands",
  latitude: null,
  longitude: null,
  property_use: "residential",
  status: "draft",
  review_note: null,
  updated_at: "2026-11-30T07:00:00Z",
  photos: [],
  units: [UNIT],
};

const PHOTOS = [
  { id: 21, url: "https://img/21.jpg", is_cover: true, sort_order: 0 },
  { id: 22, url: "https://img/22.jpg", is_cover: false, sort_order: 1 },
  { id: 23, url: "https://img/23.jpg", is_cover: false, sort_order: 2 },
];

const VEHICLE_OWNER = userWith({
  full_name: "Kamau Njoroge",
  role: "vehicle_owner",
  permissions: ["can_list_vehicles", "can_rent", "can_submit_identity"],
});

const next = () => userEvent.click(screen.getByRole("button", { name: "Next" }));

describe("owner listings", () => {
  it("invites a new landlord to add a first property", async () => {
    signIn(LANDLORD, { "GET /api/properties": { body: [] } });
    renderAt("/account/listings");

    expect(await screen.findByText("No properties yet")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Add a property" })[0]).toHaveAttribute(
      "href",
      "/account/properties/new",
    );
  });

  it("shows figures, filters and a tile per listing", async () => {
    const live = { ...PROPERTY, id: 6, title: "Sunrise Apartments", status: "active" };
    signIn(LANDLORD, {
      "GET /api/properties": { body: [{ ...PROPERTY, status: "rejected" }, live] },
    });
    renderAt("/account/listings");

    const tile = await screen.findByRole("link", { name: `${PROPERTY.title}, manage` });
    expect(within(tile).getByText("From KES 55,000.00 / month")).toBeInTheDocument();
    expect(within(tile).getByText("Needs changes")).toBeInTheDocument();
    expect(within(tile).getByText("1 unit · 1 vacant")).toBeInTheDocument();
    expect(tile).toHaveAttribute("href", "/account/properties/5");

    await userEvent.click(screen.getByRole("button", { name: "Live 1" }));
    expect(screen.queryByRole("link", { name: `${PROPERTY.title}, manage` })).toBeNull();
    expect(screen.getByRole("link", { name: "Sunrise Apartments, manage" })).toBeInTheDocument();
  });

  it("creates a property step by step, with a map pin and live totals", async () => {
    const calls = signIn(LANDLORD, {
      "GET /api/counties": { body: COUNTIES },
      "POST /api/properties": { status: 201, body: PROPERTY },
      "GET /api/properties/5": { body: PROPERTY },
    });
    renderAt("/account/properties/new");

    await userEvent.type(await screen.findByLabelText("Title"), PROPERTY.title);
    await next();
    await screen.findByRole("option", { name: "Nairobi" });
    await userEvent.selectOptions(screen.getByLabelText("County"), "47");
    await userEvent.type(screen.getByLabelText("Town"), "Nairobi");
    await userEvent.click(await screen.findByRole("button", { name: "Drop test pin" }));
    await next();
    await userEvent.type(screen.getByLabelText("Unit code"), "b1");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "2br");
    await userEvent.type(screen.getByLabelText("Monthly rent (KES)"), "55000");
    await userEvent.type(screen.getByLabelText("Service charge (KES)"), "3000");
    await userEvent.type(screen.getByLabelText("Deposit (KES)"), "55000");
    expect(screen.getByText("KES 58,000.00")).toBeInTheDocument();
    expect(screen.getByText("KES 113,000.00")).toBeInTheDocument();
    await next();
    expect(screen.getByText("-1.2676, 36.8108")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByRole("tab", { name: /Photos/ })).toBeInTheDocument();
    const body = calls.find((c) => c.method === "POST").body;
    expect(body).toMatchObject({
      title: PROPERTY.title,
      county_id: 47,
      description: null,
      latitude: -1.2676,
      longitude: 36.8108,
    });
    expect(body.units[0]).toEqual({
      code: "b1",
      unit_type: "2br",
      bedrooms: null,
      bathrooms: null,
      monthly_rent: "55000",
      deposit: "55000",
      service_charge: "3000",
    });
  });

  it("opens the step that holds a field the API refused", async () => {
    signIn(LANDLORD, {
      "GET /api/counties": { body: COUNTIES },
      "POST /api/properties": {
        status: 422,
        body: {
          error: {
            message: "Some fields are invalid.",
            details: { title: ["Shorter than minimum length 5."] },
          },
        },
      },
    });
    renderAt("/account/properties/new");

    await screen.findByLabelText("Title");
    await next();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Shorter than minimum length 5.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Basics" })).toBeInTheDocument();
  });

  it("uploads photos with progress and explains why review is refused", async () => {
    const calls = signIn(LANDLORD, {
      "GET /api/properties/5": { body: PROPERTY },
      "POST /api/listings/5/photos": { status: 201, body: PHOTOS[0] },
      "POST /api/listings/5/submit": {
        status: 409,
        body: { error: { message: "The owner's identity must be verified first." } },
      },
    });
    renderAt("/account/properties/5");

    await userEvent.upload(
      await screen.findByLabelText("Add photos"),
      new File(["x"], "room.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByText("Cover")).toBeInTheDocument();
    const upload = calls.find((c) => c.path === "/api/listings/5/photos");
    expect(upload.body.get("photo").name).toBe("room.jpg");
    expect(upload.headers.Authorization).toBe("Bearer access-1");

    await userEvent.click(screen.getByRole("button", { name: "Send for review" }));
    expect(await screen.findByText("The owner's identity must be verified first.")).toBeVisible();
  });

  it("reorders photos by dragging them", async () => {
    const calls = signIn(LANDLORD, {
      "GET /api/properties/5": { body: { ...PROPERTY, photos: PHOTOS } },
      "PATCH /api/listings/5/photos/21": { body: {} },
      "PATCH /api/listings/5/photos/22": { body: {} },
      "PATCH /api/listings/5/photos/23": { body: {} },
    });
    renderAt("/account/properties/5");

    const items = (await screen.findAllByRole("img", { name: /^Photo \d$/ })).map((img) =>
      img.closest("li"),
    );
    fireEvent.dragStart(items[2]);
    fireEvent.dragOver(items[0]);
    fireEvent.drop(items[0]);

    await waitFor(() =>
      expect(calls.filter((c) => c.method === "PATCH").map((c) => [c.path, c.body])).toEqual([
        ["/api/listings/5/photos/23", { sort_order: 0 }],
        ["/api/listings/5/photos/21", { sort_order: 1 }],
        ["/api/listings/5/photos/22", { sort_order: 2 }],
      ]),
    );
  });

  it("shows each unit's M-Pesa account and adds a unit in a dialog", async () => {
    const added = { ...UNIT, id: 12, code: "B2", paybill_ref: "U9Z8Y7X6" };
    signIn(LANDLORD, {
      "GET /api/properties/5": { body: PROPERTY },
      "POST /api/properties/5/units": { status: 201, body: added },
    });
    renderAt("/account/properties/5");

    await userEvent.click(await screen.findByRole("tab", { name: /Units/ }));
    expect(screen.getByText("U1A2B3C4")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add a unit" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Unit code"), "B2");
    await userEvent.type(within(dialog).getByLabelText("Monthly rent (KES)"), "55000");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add unit" }));

    expect(await screen.findByText("U9Z8Y7X6")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks before archiving", async () => {
    const calls = signIn(LANDLORD, {
      "GET /api/properties/5": { body: PROPERTY },
      "POST /api/listings/5/archive": { body: { ...PROPERTY, status: "archived" } },
    });
    renderAt("/account/properties/5");

    await userEvent.click(await screen.findByRole("button", { name: "Archive" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(calls.some((c) => c.path.endsWith("/archive"))).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    await userEvent.click(screen.getByRole("button", { name: "Archive listing" }));
    expect(await screen.findByText("Archived", { selector: "span" })).toBeInTheDocument();
  });

  it("shows the 403 page for someone else's property", async () => {
    signIn(LANDLORD, {
      "GET /api/properties/5": {
        status: 403,
        body: { error: { message: "You do not have permission to do this." } },
      },
    });
    renderAt("/account/properties/5");

    expect(
      await screen.findByRole("heading", { name: "This page is not available to your account" }),
    ).toBeInTheDocument();
  });

  it("shows an error state when the list cannot load", async () => {
    signIn(LANDLORD, {
      "GET /api/properties": { status: 500, body: { error: { message: "Something went wrong." } } },
    });
    renderAt("/account/listings");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
  });

  it("lets an agent see managed properties but not add one", async () => {
    signIn(
      userWith({ role: "agent", permissions: ["can_manage_for_landlords", "can_submit_identity"] }),
      { "GET /api/properties": { body: [] } },
    );
    renderAt("/account/listings");

    expect(
      await screen.findByText("Landlords can give you access to a property they own."),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Add a property" })).toBeNull();
    expect(screen.getByRole("link", { name: "Managed properties" })).toBeInTheDocument();
  });
});

describe("vehicle owner", () => {
  it("uploads the insurance certificate and returns to the step with an error", async () => {
    const calls = signIn(VEHICLE_OWNER, {
      "GET /api/counties": { body: COUNTIES },
      "POST /api/uploads/insurance": {
        status: 201,
        body: { url: "https://res.cloudinary.com/t/raw/upload/cert.pdf", public_id: "cert" },
      },
      "POST /api/vehicles": {
        status: 422,
        body: {
          error: {
            message: "Some fields are invalid.",
            details: { vehicle: { registration_no: ["Enter a registration such as KDK 123A."] } },
          },
        },
      },
    });
    renderAt("/account/vehicles/new");

    await userEvent.type(await screen.findByLabelText("Registration"), "123");
    await next();
    await userEvent.type(screen.getByLabelText("Daily rate (KES)"), "3500");
    await userEvent.type(screen.getByLabelText("Weekly rate (KES)"), "21000");
    expect(screen.getByText("14% less than 7 single days")).toBeInTheDocument();
    await next();
    await userEvent.upload(
      screen.getByLabelText("Upload certificate"),
      new File(["%PDF"], "cert.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByRole("link", { name: "View uploaded certificate" })).toBeVisible();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Enter a registration such as KDK 123A.")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Vehicle" })).toBeInTheDocument();
    const body = calls.find((c) => c.path === "/api/vehicles").body;
    expect(body.category).toBe("car");
    expect(body.vehicle).toMatchObject({
      registration_no: "123",
      daily_rate: "3500",
      self_drive: true,
      with_driver: false,
      insurance_doc_url: "https://res.cloudinary.com/t/raw/upload/cert.pdf",
    });
  });
});
