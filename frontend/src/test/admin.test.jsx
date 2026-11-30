import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderAt, signIn, userWith } from "./helpers";

const ADMIN = userWith({
  id: 9,
  full_name: "Ada Wekesa",
  role: "admin",
  permissions: ["can_manage_users", "can_review_listings"],
});

const PENDING = {
  id: 7,
  category: "property",
  title: "Riverside Court, Westlands",
  town: "Nairobi",
  county: { id: 47, name: "Nairobi" },
  status: "pending_review",
  description: null,
  updated_at: "2026-11-30T07:00:00Z",
  owner: { id: 1, full_name: "Wanjiku Mwangi" },
  photos: [{ id: 1, url: "https://img/1.jpg", is_cover: true, sort_order: 0 }],
  units: [{ id: 3, monthly_rent: "55000.00" }],
  vehicle: null,
  checks: [
    { label: "Owner's identity is verified", passed: true },
    { label: "1 photo uploaded", passed: true },
    { label: "1 unit with rent set", passed: true },
  ],
};

const RENTER = {
  id: 3,
  full_name: "Otieno Ouma",
  email: "otieno@test.com",
  phone: "254733000003",
  role: "renter",
  kyc_status: "verified",
  is_active: true,
};

describe("administration", () => {
  it("shows administrators their queues", async () => {
    signIn(ADMIN);
    renderAt("/account");

    const nav = await screen.findByRole("navigation", { name: "Account" });
    const labels = [...nav.querySelectorAll("a")].map((a) => a.textContent);
    expect(labels).toEqual([
      "Overview",
      "Review listings",
      "Identity checks",
      "Users",
      "Profile",
      "Browse rentals",
    ]);
  });

  it("approves a listing after showing its checks", async () => {
    const calls = signIn(ADMIN, {
      "GET /api/admin/listings": [{ body: [PENDING] }, { body: [] }],
      "POST /api/admin/listings/7/approve": { body: { ...PENDING, status: "active" } },
    });
    renderAt("/admin/listings");

    expect(await screen.findByRole("heading", { name: PENDING.title })).toBeInTheDocument();
    expect(screen.getByText("From KES 55,000.00 a month", { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText(/^Passed:/)).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Approve and publish" }));

    expect(await screen.findByText("Nothing to review")).toBeInTheDocument();
    expect(calls.some((c) => c.path === "/api/admin/listings/7/approve")).toBe(true);
  });

  it("needs a reason before rejecting", async () => {
    const calls = signIn(ADMIN, {
      "GET /api/admin/listings": [{ body: [PENDING] }, { body: [] }],
      "POST /api/admin/listings/7/reject": { body: { ...PENDING, status: "rejected" } },
    });
    renderAt("/admin/listings");

    const reject = await screen.findByRole("button", { name: "Reject" });
    expect(reject).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Reason the owner will see/), "Blurry photos.");
    await userEvent.click(reject);

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith("/reject")).body).toEqual({
        reason: "Blurry photos.",
      }),
    );
  });

  it("searches users and suspends one with a reason", async () => {
    const calls = signIn(ADMIN, {
      "GET /api/admin/users": { body: { items: [RENTER], page: 1, pages: 1, total: 1 } },
      "POST /api/admin/users/3/suspend": { body: { ...RENTER, is_active: false } },
    });
    renderAt("/admin/users");

    await userEvent.type(await screen.findByLabelText("Search"), "oti");
    await waitFor(() => expect(calls.api().at(-1).path).toBe("/api/admin/users?q=oti&page=1"));
    await userEvent.click(screen.getByRole("button", { name: "Renter" }));
    await waitFor(() =>
      expect(calls.api().at(-1).path).toBe("/api/admin/users?q=oti&role=renter&page=1"),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Suspend Otieno Ouma" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(/Reason to suspend/),
      "Fake listings reported.",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Suspend user" }));

    const row = (await screen.findByText("Otieno Ouma", { selector: "p" })).closest("tr");
    expect(await within(row).findByText("Suspended")).toBeInTheDocument();
    expect(calls.api().at(-1).body).toEqual({ reason: "Fake listings reported." });
    expect(await screen.findByText("Otieno Ouma is suspended.")).toBeInTheDocument();
  });

  it("will not publish a listing while a check fails", async () => {
    const failing = {
      ...PENDING,
      checks: [{ label: "Owner's identity is verified", passed: false }],
    };
    signIn(ADMIN, { "GET /api/admin/listings": { body: [failing] } });
    renderAt("/admin/listings");

    expect(await screen.findByRole("button", { name: "Approve and publish" })).toBeDisabled();
    expect(screen.getByText(/^Failed:/)).toBeInTheDocument();
  });

  it("moves through the queue with J and K and opens photos full screen", async () => {
    const second = { ...PENDING, id: 8, title: "Garden maisonette, Lavington" };
    signIn(ADMIN, { "GET /api/admin/listings": { body: [PENDING, second] } });
    renderAt("/admin/listings");

    await screen.findByRole("heading", { name: PENDING.title });
    await userEvent.keyboard("j");
    expect(await screen.findByRole("heading", { name: second.title })).toBeInTheDocument();
    await userEvent.keyboard("k");
    expect(await screen.findByRole("heading", { name: PENDING.title })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Open photo 1" }));
    expect(screen.getByRole("dialog", { name: "Photo 1 of 1" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers common reasons when rejecting", async () => {
    const calls = signIn(ADMIN, {
      "GET /api/admin/listings": [{ body: [PENDING] }, { body: [] }],
      "POST /api/admin/listings/7/reject": { body: { ...PENDING, status: "rejected" } },
    });
    renderAt("/admin/listings");

    await userEvent.click(await screen.findByRole("button", { name: "The price looks wrong." }));
    await userEvent.click(screen.getByRole("button", { name: "Reject" }));

    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith("/reject")).body).toEqual({
        reason: "The price looks wrong.",
      }),
    );
  });

  it("refuses admin pages to other roles", async () => {
    signIn(userWith({ role: "renter", permissions: ["can_rent", "can_submit_identity"] }));
    renderAt("/admin/users");

    expect(
      await screen.findByRole("heading", { name: "This page is not available to your account" }),
    ).toBeInTheDocument();
  });
});

describe("identity", () => {
  it("uploads the three documents", async () => {
    const calls = signIn(undefined, {
      "GET /api/me/identity": [
        { body: { kyc_status: "not_started", latest: null } },
        {
          body: {
            kyc_status: "pending",
            latest: { id: 1, status: "pending", created_at: "2026-11-30T07:00:00Z" },
          },
        },
      ],
      "POST /api/me/identity": { status: 201, body: { id: 1, status: "pending" } },
    });
    URL.createObjectURL = () => "blob:preview";
    URL.revokeObjectURL = () => {};
    renderAt("/account/identity");

    const send = await screen.findByRole("button", { name: "Send for review" });
    expect(send).toBeDisabled();
    for (const label of [/Front of your ID/, /Back of your ID/, /A selfie/]) {
      const file = new File(["x"], "doc.jpg", { type: "image/jpeg" });
      await userEvent.upload(screen.getByLabelText(label), file);
    }
    await userEvent.click(send);

    expect(await screen.findByText(/We are checking your documents/)).toBeInTheDocument();
    const upload = calls.find((c) => c.method === "POST");
    expect([...upload.body.keys()]).toEqual(["id_front", "id_back", "selfie"]);
  });
});

describe("notifications", () => {
  it("shows unread notices and marks them read", async () => {
    const notice = {
      id: 4,
      kind: "listing.approved",
      title: "Your listing is live",
      body: "“Sunrise Apartments” is now visible to renters.",
      link: "/account",
      is_read: false,
      created_at: new Date().toISOString(),
    };
    const calls = signIn(undefined, {
      "GET /api/me/notifications": { body: { unread: 1, items: [notice] } },
      "POST /api/me/notifications/read": {
        body: { unread: 0, items: [{ ...notice, is_read: true }] },
      },
    });
    renderAt("/account");

    const bell = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    await userEvent.click(bell);
    expect(screen.getByText("Your listing is live")).toBeInTheDocument();
    expect(screen.getByText("just now")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mark all read" }));

    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(calls.find((c) => c.path === "/api/me/notifications/read").body).toEqual({});
  });

  it("shows administrators what is waiting on the overview", async () => {
    signIn(ADMIN, {
      "GET /api/admin/listings": { body: [PENDING] },
      "GET /api/admin/identity-checks": { body: [] },
    });
    renderAt("/account");

    const tile = (await screen.findByText("Listings to review")).closest("a");
    expect(within(tile).getByText("1")).toBeInTheDocument();
    expect(tile).toHaveAttribute("href", "/admin/listings");
  });
});
