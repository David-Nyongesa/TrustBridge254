import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { LANDLORD, renderAt, signIn, userWith } from "./helpers";

const RENTER = userWith({
  id: 3,
  role: "renter",
  full_name: "Otieno Ouma",
  kyc_status: "verified",
  permissions: ["can_rent", "can_submit_identity"],
});

const LISTING = { id: 5, category: "property", title: "Sunrise Apartments", town: "Nairobi" };
const CAR = { id: 8, category: "car", title: "Toyota Prado TX 2019", town: "Nairobi" };

const PROPERTY_DETAIL = {
  ...LISTING,
  photos: [{ id: 1, url: "https://img/5.jpg", is_cover: true }],
  units: [
    { id: 11, code: "A4", unit_type: "1br" },
    { id: 12, code: "A5", unit_type: "2br" },
  ],
  vehicle: null,
};

const CAR_DETAIL = {
  ...CAR,
  photos: [],
  units: [],
  vehicle: { self_drive: true, with_driver: true, min_driver_age: 23 },
};

const QUOTE = {
  category: "property",
  days: null,
  lines: [
    { label: "First month's rent", amount: "45000.00" },
    { label: "Service charge", amount: "3000.00" },
  ],
  deposit: "45000.00",
  total: "93000.00",
  available: true,
};

const request = (changes = {}) => ({
  id: 1,
  kind: "tenancy",
  status: "pending",
  agreement_id: null,
  listing: { ...LISTING, cover_url: null },
  unit: { id: 11, code: "A4", unit_type: "1br" },
  renter: { id: 3, full_name: "Otieno Ouma", is_verified: true },
  start_date: "2026-12-14",
  end_date: null,
  days: null,
  occupants: 2,
  with_driver: false,
  message: "I work nearby.",
  quoted_total: "93000.00",
  licence_on_file: false,
  licence_expires_on: null,
  driver_age: null,
  decision_note: null,
  decided_at: null,
  expires_at: null,
  created_at: "2026-12-10T08:00:00Z",
  ...changes,
});

const page = (items, extra = {}) => ({ items, page: 1, pages: 1, total: items.length, ...extra });

const terms = {
  title: "Residential and commercial tenancy agreement",
  figures: [
    ["Monthly rent", "KES 45,000"],
    ["Deposit", "KES 45,000"],
  ],
  sections: [
    { heading: "The parties", clauses: ["Landlord: Wanjiku Mwangi.", "Tenant: Otieno Ouma."] },
    { heading: "Cancellation", clauses: ["Moderate policy: Full refund up to 7 days before."] },
  ],
};

const agreement = (changes = {}) => ({
  id: 9,
  number: "TB-2026-00009",
  kind: "tenancy",
  status: "awaiting_signature",
  request_id: 1,
  listing: { ...LISTING, cover_url: null },
  unit: { id: 11, code: "A4", unit_type: "1br" },
  start_date: "2026-12-14",
  end_date: null,
  billing_cycle: "monthly",
  rate: "45000.00",
  deposit: "45000.00",
  due_day: 14,
  grace_days: 5,
  late_fee: "0.00",
  notice_days: 30,
  cancellation_policy: "moderate",
  policy_text: "Full refund up to 7 days before.",
  terms,
  owner: {
    id: 1,
    label: "Landlord",
    full_name: "Wanjiku Mwangi",
    signed_name: null,
    signed_at: null,
  },
  renter: { id: 3, label: "Tenant", full_name: "Otieno Ouma", signed_name: null, signed_at: null },
  counterpart: { full_name: "Wanjiku Mwangi", phone: "254711000001", email: "wanjiku@test.com" },
  my_side: "renter",
  can_sign: true,
  sign_by: "2026-12-13T08:00:00Z",
  fully_signed: false,
  has_pdf: false,
  created_at: "2026-12-10T08:00:00Z",
  ...changes,
});

describe("apply and book", () => {
  it("applies for a unit with the full price beside the form", async () => {
    const calls = signIn(RENTER, {
      "GET /api/listings/5": { body: PROPERTY_DETAIL },
      "GET /api/listings/5/quote?unit_id=11": { body: QUOTE },
      "POST /api/rental-requests": { status: 201, body: request() },
      "GET /api/rental-requests/1": { body: request() },
    });
    renderAt("/account/apply/5?unit=11");

    expect(
      await screen.findByRole("heading", { name: "Request Sunrise Apartments" }),
    ).toBeInTheDocument();
    const summary = within(screen.getByRole("complementary", { name: "Summary" }));
    expect(await summary.findByText("KES 93,000.00")).toBeInTheDocument();
    expect(summary.getByText("Refundable deposit")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Move-in date"), "2026-12-14");
    await userEvent.type(screen.getByLabelText("People moving in"), "2");
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    await userEvent.type(screen.getByLabelText(/Note to the owner/), "I work nearby.");
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("Application sent to the owner.")).toBeInTheDocument();
    const post = calls.find((call) => call.method === "POST");
    expect(post.body).toMatchObject({
      listing_id: 5,
      unit_id: 11,
      start_date: "2026-12-14",
      occupants: 2,
      message: "I work nearby.",
    });
    expect(await screen.findByRole("heading", { name: "Sunrise Apartments" })).toBeInTheDocument();
  });

  it("asks an unverified renter to verify first", async () => {
    signIn(userWith({ ...RENTER, kyc_status: "not_started" }), {
      "GET /api/listings/5": { body: PROPERTY_DETAIL },
    });
    renderAt("/account/apply/5?unit=11");

    expect(await screen.findByRole("link", { name: "Verify now" })).toHaveAttribute(
      "href",
      "/account/identity",
    );
  });

  it("books a self-drive vehicle with a licence upload and sends the dates", async () => {
    const calls = signIn(RENTER, {
      "GET /api/listings/8": { body: CAR_DETAIL },
      "GET /api/listings/8/quote": ({ path }) => ({
        body: {
          category: "car",
          days: 3,
          lines: [{ label: "3 days", amount: "36000.00" }],
          deposit: "30000.00",
          total: "66000.00",
          available: !path.includes("with_driver"),
        },
      }),
      "POST /api/uploads/licence": {
        status: 201,
        body: { url: "https://res.cloudinary.com/x/trustbridge254/licences/3/l.jpg" },
      },
      "POST /api/rental-requests": { status: 201, body: request({ id: 2, kind: "vehicle_hire" }) },
      "GET /api/rental-requests/2": {
        body: request({ id: 2, kind: "vehicle_hire", end_date: "2026-12-07", days: 3 }),
      },
    });
    renderAt("/account/apply/8?start=2026-12-04&end=2026-12-07");

    expect(await screen.findByText("KES 66,000.00", {}, { timeout: 3000 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));

    expect(screen.getByText(/at least 23 on the pick-up day/)).toBeInTheDocument();
    const file = new File(["x"], "licence.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByLabelText(/Driving licence/), file);
    expect(await screen.findByText("licence.jpg uploaded privately")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Licence expires on"), "2030-01-01");
    await userEvent.type(screen.getByLabelText("Date of birth"), "1990-05-20");
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("Booking request sent.")).toBeInTheDocument();
    const post = calls.find(
      (call) => call.method === "POST" && call.path === "/api/rental-requests",
    );
    expect(post.body).toMatchObject({
      listing_id: 8,
      start_date: "2026-12-04",
      end_date: "2026-12-07",
      with_driver: false,
      licence_url: "https://res.cloudinary.com/x/trustbridge254/licences/3/l.jpg",
      licence_expires_on: "2030-01-01",
      driver_birth_date: "1990-05-20",
    });
  });

  it("jumps back to the step with the field the API refuses and warns when dates are gone", async () => {
    signIn(RENTER, {
      "GET /api/listings/8": { body: CAR_DETAIL },
      "GET /api/listings/8/quote": {
        body: {
          category: "car",
          days: 3,
          lines: [],
          deposit: "30000.00",
          total: "66000.00",
          available: false,
        },
      },
      "POST /api/rental-requests": {
        status: 422,
        body: {
          error: {
            code: 422,
            message: "Some fields are invalid.",
            details: {
              driver_birth_date: ["The driver must be at least 23 years old on the pick-up day."],
            },
          },
        },
      },
    });
    renderAt("/account/apply/8?start=2026-12-04&end=2026-12-07&driver=0");

    expect(await screen.findByText(/no longer free for those dates/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText(/must be at least 23 years old/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "The driver" })).toBeInTheDocument();
  });

  it("explains when the listing is not available", async () => {
    signIn(RENTER, {
      "GET /api/listings/5": { status: 404, body: { error: { message: "Listing not found." } } },
    });
    renderAt("/account/apply/5");

    expect(await screen.findByText("This listing is not available")).toBeInTheDocument();
  });
});

describe("my rentals", () => {
  it("lists requests and agreements, filters, and shows what needs a signature", async () => {
    signIn(RENTER, {
      "GET /api/me/rental-requests?page=1": {
        body: page([
          request(),
          request({
            id: 2,
            status: "approved",
            kind: "vehicle_hire",
            end_date: "2026-12-17",
            listing: { ...CAR, cover_url: null },
          }),
        ]),
      },
      "GET /api/me/rental-requests?page=1&status=approved": {
        body: page([request({ id: 2, status: "approved" })]),
      },
      "GET /api/me/agreements?page=1": { body: page([agreement()]) },
    });
    renderAt("/account/rentals");

    expect((await screen.findAllByText("Sunrise Apartments")).length).toBeGreaterThan(0);
    // once as a filter chip and once as the status of the first request
    expect(screen.getAllByText("Waiting for the owner")).toHaveLength(2);
    expect(screen.getByText(/Move in/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Approved" }));
    await waitFor(() => expect(screen.getAllByText("Waiting for the owner")).toHaveLength(1));

    await userEvent.click(screen.getByRole("tab", { name: /Agreements/ }));
    expect(await screen.findByText("TB-2026-00009")).toBeInTheDocument();
    expect(screen.getByText("Waiting for your signature")).toBeInTheDocument();
  });

  it("invites you to browse when there is nothing yet and reports errors", async () => {
    signIn(RENTER, { "GET /api/me/rental-requests?page=1": { body: page([]) } });
    renderAt("/account/rentals");

    expect(await screen.findByText("No requests yet")).toBeInTheDocument();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: "Browse rentals" })).toHaveAttribute("href", "/houses");
  });

  it("shows an error when the list cannot load", async () => {
    signIn(RENTER, {
      "GET /api/me/rental-requests?page=1": {
        status: 500,
        body: { error: { message: "Something went wrong." } },
      },
    });
    renderAt("/account/rentals");

    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
  });

  it("is closed to accounts that cannot rent", async () => {
    signIn(userWith({ permissions: ["can_review_listings"] }));
    renderAt("/account/rentals");

    expect(
      await screen.findByText("This page is not available to your account"),
    ).toBeInTheDocument();
  });
});

describe("a request", () => {
  it("shows where it stands and can be withdrawn after confirming", async () => {
    signIn(RENTER, {
      "GET /api/rental-requests/1": { body: request({ expires_at: "2026-12-11T08:00:00Z" }) },
      "POST /api/rental-requests/1/withdraw": { body: request({ status: "withdrawn" }) },
    });
    renderAt("/account/rentals/requests/1");

    expect(await screen.findByText("Owner decides")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Withdraw request" }));
    const dialog = screen.getByRole("dialog", { name: "Withdraw request" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Withdraw" }));

    expect(await screen.findByText("Request withdrawn.")).toBeInTheDocument();
    expect(screen.getAllByText("Withdrawn").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Withdraw request" })).toBeNull();
  });

  it("links an approved request to its agreement", async () => {
    signIn(RENTER, {
      "GET /api/rental-requests/1": {
        body: request({ status: "approved", agreement_id: 9, decision_note: "Welcome" }),
      },
    });
    renderAt("/account/rentals/requests/1");

    expect(await screen.findByText(/Welcome/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Read and sign" })).toHaveAttribute(
      "href",
      "/account/rentals/agreements/9",
    );
  });

  it("handles a request that is not yours or does not exist", async () => {
    signIn(RENTER, {
      "GET /api/rental-requests/1": { status: 403, body: { error: { message: "Forbidden" } } },
      "GET /api/rental-requests/2": {
        status: 404,
        body: { error: { message: "Request not found." } },
      },
    });
    renderAt("/account/rentals/requests/1");
    expect(await screen.findByText("This request is not yours")).toBeInTheDocument();
  });
});

describe("the owner's request queue", () => {
  const owner = LANDLORD;

  it("approves a request with a note", async () => {
    const calls = signIn(owner, {
      "GET /api/owner/rental-requests?page=1&status=pending": { body: page([request()]) },
      "GET /api/rental-requests/1": { body: request() },
      "POST /api/rental-requests/1/approve": { body: request({ status: "approved" }) },
    });
    renderAt("/owner/requests");

    expect(await screen.findByRole("navigation", { name: "Requests" })).toBeInTheDocument();
    expect(await screen.findByText("Identity verified")).toBeInTheDocument();
    expect(screen.getByText("Waiting for you")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Note to the renter/), "Welcome");
    await userEvent.click(screen.getByRole("button", { name: "Approve request" }));

    expect(await screen.findByText("Approved. Draft the agreement next.")).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith("/approve")).body).toEqual({ note: "Welcome" });
    expect(await screen.findByRole("heading", { name: "Draft the agreement" })).toBeInTheDocument();
  });

  it("declines only with a reason of at least five characters", async () => {
    const calls = signIn(owner, {
      "GET /api/owner/rental-requests?page=1&status=pending": { body: page([request()]) },
      "GET /api/rental-requests/1": { body: request() },
      "POST /api/rental-requests/1/reject": { body: request({ status: "rejected" }) },
    });
    renderAt("/owner/requests");

    const decline = await screen.findByRole("button", { name: "Decline request" });
    expect(decline).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "The dates are no longer free." }));
    expect(decline).toBeEnabled();
    await userEvent.click(decline);

    expect(await screen.findByText("Declined. The renter was told why.")).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith("/reject")).body).toEqual({
      reason: "The dates are no longer free.",
    });
  });

  it("shows the licence and age checks for a self-drive booking", async () => {
    const hire = request({
      id: 4,
      kind: "vehicle_hire",
      unit: null,
      end_date: "2026-12-17",
      days: 3,
      licence_on_file: true,
      licence_expires_on: "2030-01-01",
      driver_age: 36,
    });
    signIn(owner, {
      "GET /api/owner/rental-requests?page=1&status=pending": { body: page([hire]) },
      "GET /api/rental-requests/4": { body: hire },
    });
    renderAt("/owner/requests/4");

    expect(await screen.findByText(/Licence on file, valid until/)).toBeInTheDocument();
    expect(screen.getByText(/Driver is 36 years old/)).toBeInTheDocument();
  });

  it("drafts the agreement and opens it", async () => {
    const approved = request({ status: "approved" });
    const calls = signIn(owner, {
      "GET /api/owner/rental-requests?page=1&status=pending": { body: page([approved]) },
      "GET /api/rental-requests/1": { body: approved },
      "POST /api/rental-requests/1/agreement": {
        status: 201,
        body: agreement({ my_side: "owner" }),
      },
      "GET /api/agreements/9": { body: agreement({ my_side: "owner" }) },
      "GET /api/agreements/9/handovers": { body: [] },
    });
    renderAt("/owner/requests/1");

    await userEvent.clear(await screen.findByLabelText("Notice period (days)"));
    await userEvent.type(screen.getByLabelText("Notice period (days)"), "60");
    await userEvent.selectOptions(screen.getByLabelText("Cancellation policy"), "strict");
    await userEvent.click(screen.getByRole("button", { name: "Draft agreement" }));

    expect(
      await screen.findByText("Agreement drafted. The renter has 72 hours to sign."),
    ).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith("/agreement")).body).toMatchObject({
      notice_days: 60,
      grace_days: 5,
      cancellation_policy: "strict",
    });
    expect(await screen.findByText("TB-2026-00009")).toBeInTheDocument();
  });

  it("shows an empty queue, an error, and is closed to renters", async () => {
    signIn(owner, { "GET /api/owner/rental-requests?page=1&status=pending": { body: page([]) } });
    renderAt("/owner/requests");
    expect(await screen.findByText("No requests waiting")).toBeInTheDocument();
  });

  it("closes the queue to renters", async () => {
    signIn(RENTER);
    renderAt("/owner/requests");
    expect(
      await screen.findByText("This page is not available to your account"),
    ).toBeInTheDocument();
  });

  it("reports a queue that cannot load", async () => {
    signIn(owner, {
      "GET /api/owner/rental-requests?page=1&status=pending": {
        status: 500,
        body: { error: { message: "Something went wrong." } },
      },
    });
    renderAt("/owner/requests");
    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
  });
});

describe("the agreement", () => {
  it("shows the wording and signature status, and signs with the typed name", async () => {
    const calls = signIn(RENTER, {
      "GET /api/agreements/9": { body: agreement() },
      "POST /api/agreements/9/sign": ({ body }) =>
        body.typed_name === "Otieno Ouma"
          ? {
              body: agreement({
                can_sign: false,
                status: "awaiting_payment",
                fully_signed: true,
                renter: {
                  ...agreement().renter,
                  signed_name: "Otieno Ouma",
                  signed_at: "2026-12-10T09:00:00Z",
                },
                owner: {
                  ...agreement().owner,
                  signed_name: "Wanjiku Mwangi",
                  signed_at: "2026-12-10T08:30:00Z",
                },
              }),
            }
          : {
              status: 422,
              body: {
                error: {
                  code: 422,
                  message: "Some fields are invalid.",
                  details: {
                    typed_name: ["Type your full name exactly as it appears on your account."],
                  },
                },
              },
            },
    });
    renderAt("/account/rentals/agreements/9");

    expect(await screen.findByRole("heading", { level: 1, name: terms.title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1. The parties" })).toBeInTheDocument();
    expect(screen.getByText("Monthly rent")).toBeInTheDocument();
    expect(screen.getAllByText("Has not signed yet")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Sign agreement" }));
    const dialog = screen.getByRole("dialog", { name: "Sign the agreement" });
    const submit = within(dialog).getByRole("button", { name: "Sign agreement" });
    expect(submit).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText("Your full name"), "Otieno");
    await userEvent.click(within(dialog).getByRole("checkbox"));
    await userEvent.click(submit);
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Your full name")).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );

    await userEvent.type(within(dialog).getByLabelText("Your full name"), " Ouma");
    await userEvent.click(submit);
    expect(await screen.findByText("Signed.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Download PDF" })).toBeInTheDocument();
    expect(calls.filter((c) => c.path.endsWith("/sign"))).toHaveLength(2);
  });

  it("shows the other sides contact details", async () => {
    signIn(RENTER, { "GET /api/agreements/9": { body: agreement() } });
    renderAt("/account/rentals/agreements/9");

    expect(await screen.findByRole("link", { name: /\+254711000001/ })).toHaveAttribute(
      "href",
      "tel:+254711000001",
    );
    expect(screen.getByText("Contact the owner")).toBeInTheDocument();
  });

  it("explains the cancellation policy before cancelling and sends the reason", async () => {
    const calls = signIn(RENTER, {
      "GET /api/agreements/9": { body: agreement() },
      "GET /api/agreements/9/cancellation": {
        body: {
          policy: "moderate",
          policy_text: "Full refund up to 7 days before.",
          cancelled_by: "renter",
          refund_percent: 50,
          refund_amount: "22500.00",
          deposit_returned: "45000.00",
        },
      },
      "POST /api/agreements/9/cancel": {
        body: { agreement: agreement({ status: "cancelled", can_sign: false }), cancellation: {} },
      },
    });
    renderAt("/account/rentals/agreements/9");

    await userEvent.click(await screen.findByRole("button", { name: "Cancel agreement" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancel the agreement" });
    expect(await within(dialog).findByText(/returns 50% of the first payment/)).toBeInTheDocument();
    await userEvent.type(
      within(dialog).getByLabelText(/Why are you cancelling/),
      "Found another place",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel agreement" }));

    expect(await screen.findByText("Agreement cancelled.")).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith("/cancel")).body).toEqual({
      reason: "Found another place",
    });
    expect((await screen.findAllByText("Cancelled")).length).toBeGreaterThan(0);
  });

  it("gives notice with the earliest day shown, and records and confirms a handover", async () => {
    const active = agreement({
      status: "active",
      can_sign: false,
      fully_signed: true,
      start_date: "2020-01-01",
    });
    const calls = signIn(RENTER, {
      "GET /api/agreements/9": { body: active },
      "GET /api/agreements/9/handovers": [
        {
          body: [
            {
              id: 1,
              stage: "move_in",
              notes: "Keys: 2",
              photo_urls: [],
              deductions: "0.00",
              odometer_km: null,
              fuel_level_pct: null,
              renter_confirmed_at: null,
              created_at: "2026-12-10T09:00:00Z",
            },
          ],
        },
        {
          body: [
            {
              id: 1,
              stage: "move_in",
              notes: "Keys: 2",
              photo_urls: [],
              deductions: "0.00",
              odometer_km: null,
              fuel_level_pct: null,
              renter_confirmed_at: "2026-12-10T10:00:00Z",
              created_at: "2026-12-10T09:00:00Z",
            },
          ],
        },
      ],
      "POST /api/agreements/9/handovers/move_in/confirm": { body: {} },
      "POST /api/agreements/9/notice": { body: { ...active, status: "notice_given" } },
    });
    renderAt("/account/rentals/agreements/9");

    expect(await screen.findByText("Waiting for the renter")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm it is correct" }));
    expect(await screen.findByText("Confirmed.")).toBeInTheDocument();
    expect(await screen.findByText(/^Confirmed /)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Give notice" }));
    const dialog = screen.getByRole("dialog", { name: "Give notice" });
    expect(within(dialog).getByText(/30 days/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Move-out day"), "2027-02-01");
    await userEvent.click(within(dialog).getByRole("button", { name: "Give notice" }));
    expect(await screen.findByText("Notice given.")).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith("/notice")).body.move_out_date).toBe("2027-02-01");
  });

  it("lets the owner record a vehicle pick-up with readings and photos", async () => {
    const hire = agreement({
      kind: "vehicle_hire",
      status: "active",
      my_side: "owner",
      can_sign: false,
      fully_signed: true,
      unit: null,
      start_date: "2026-12-04",
      end_date: "2026-12-07",
    });
    const calls = signIn(LANDLORD, {
      "GET /api/agreements/9": { body: hire },
      "GET /api/agreements/9/handovers": [{ body: [] }, { body: [] }],
      "POST /api/uploads/handover-photo": {
        status: 201,
        body: { url: "https://res.cloudinary.com/x/trustbridge254/handovers/1/f.jpg" },
      },
      "POST /api/agreements/9/handovers": { status: 201, body: { id: 1, stage: "pickup" } },
    });
    renderAt("/account/rentals/agreements/9");

    await userEvent.click(await screen.findByRole("button", { name: /Record pick-up checklist/ }));
    const dialog = screen.getByRole("dialog", { name: "Record Pick-up checklist" });
    await userEvent.type(within(dialog).getByLabelText("Odometer (km)"), "84210");
    await userEvent.type(within(dialog).getByLabelText("Fuel level (%)"), "75");
    await userEvent.upload(
      within(dialog).getByLabelText(/Photos/),
      new File(["x"], "front.jpg", { type: "image/jpeg" }),
    );
    expect(await within(dialog).findByText("1 photo added")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save record" }));

    expect(
      await screen.findByText("Recorded. The renter has been asked to confirm."),
    ).toBeInTheDocument();
    expect(
      calls.find((c) => c.method === "POST" && c.path.endsWith("/handovers")).body,
    ).toMatchObject({
      stage: "pickup",
      odometer_km: 84210,
      fuel_level_pct: 75,
      photo_urls: ["https://res.cloudinary.com/x/trustbridge254/handovers/1/f.jpg"],
    });
  });

  it("handles an agreement that is not yours", async () => {
    signIn(RENTER, {
      "GET /api/agreements/9": { status: 403, body: { error: { message: "Forbidden" } } },
    });
    renderAt("/account/rentals/agreements/9");

    expect(await screen.findByText("This agreement is not yours")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to my rentals" })).toBeInTheDocument();
  });
});
