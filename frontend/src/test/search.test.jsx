import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { mockApi, renderAt, signIn, userWith } from "./helpers";

vi.mock("../components/maps/ResultsMap", () => ({
  default: ({ listings, onSelect }) => (
    <div>
      {listings
        .filter((listing) => listing.latitude != null)
        .map((listing) => (
          <button key={listing.id} type="button" onClick={() => onSelect(listing.id)}>
            Pin {listing.title}
          </button>
        ))}
    </div>
  ),
}));

vi.mock("../components/maps/PlaceMap", () => ({
  default: ({ latitude, longitude }) => <p>Map at {`${latitude}, ${longitude}`}</p>,
}));

const OWNER = { first_name: "Wanjiku", verified: true, member_since: "2025-03-01T08:00:00Z" };
const COUNTIES = [
  { id: 1, name: "Mombasa" },
  { id: 47, name: "Nairobi" },
];

const PROPERTY_CARD = {
  id: 5,
  category: "property",
  title: "Sunrise Apartments, Kilimani",
  town: "Nairobi",
  neighbourhood: "Kilimani",
  county: { id: 47, name: "Nairobi" },
  latitude: -1.2921,
  longitude: 36.7856,
  cover_url: "https://img/5.jpg",
  photo_count: 4,
  price: "30000.00",
  price_period: "month",
  available_units: 2,
  owner: OWNER,
  vehicle: null,
};

const CHEAPER_CARD = {
  ...PROPERTY_CARD,
  id: 6,
  title: "Studio near Ruaka town",
  town: "Ruaka",
  neighbourhood: null,
  county: { id: 22, name: "Kiambu" },
  latitude: null,
  longitude: null,
  price: "15000.00",
  available_units: 1,
  owner: { ...OWNER, verified: false },
};

const CAR_CARD = {
  ...PROPERTY_CARD,
  id: 8,
  category: "car",
  title: "Toyota Prado TX 2019",
  price: "12000.00",
  price_period: "day",
  available_units: 1,
  vehicle: {
    make: "Toyota",
    model: "Prado",
    year: 2019,
    transmission: "automatic",
    seats: 7,
    self_drive: true,
    with_driver: false,
  },
};

const unit = (id, code, rent, extra = {}) => ({
  id,
  code,
  unit_type: "1br",
  bedrooms: 1,
  bathrooms: 1,
  monthly_rent: `${rent}.00`,
  service_charge: "2500.00",
  deposit: `${rent}.00`,
  monthly_total: `${rent + 2500}.00`,
  move_in_total: `${2 * rent + 2500}.00`,
  ...extra,
});

const PROPERTY_DETAIL = {
  id: 5,
  category: "property",
  title: "Sunrise Apartments, Kilimani",
  description: "Borehole and backup power.",
  county: { id: 47, name: "Nairobi" },
  town: "Nairobi",
  neighbourhood: "Kilimani",
  latitude: -1.2921,
  longitude: 36.7856,
  property_use: "residential",
  published_at: "2026-11-20T08:00:00Z",
  photos: [1, 2, 3, 4, 5].map((n) => ({
    id: n,
    url: `https://img/5-${n}.jpg`,
    is_cover: n === 1,
    sort_order: n,
  })),
  owner: OWNER,
  vehicle: null,
  units: [unit(12, "A5", 30000), unit(13, "B2", 40000, { unit_type: "2br", bedrooms: 2 })],
};

const CAR_DETAIL = {
  ...PROPERTY_DETAIL,
  id: 8,
  category: "car",
  title: "Toyota Prado TX 2019",
  latitude: null,
  longitude: null,
  photos: [],
  units: [],
  vehicle: {
    ...CAR_CARD.vehicle,
    registration_no: "KDK 123A",
    fuel_type: "diesel",
    daily_rate: "3500.00",
    weekly_rate: "21000.00",
    deposit: "10000.00",
    driver_daily_rate: "2000.00",
    with_driver: true,
    min_driver_age: 25,
    insurance_type: "comprehensive",
    insurance_expires_on: "2027-06-30",
  },
};

const page = (items, extra = {}) => ({
  body: { items, page: 1, pages: 1, total: items.length, ...extra },
});

function lastSearch(calls) {
  const call = calls.filter((c) => c.path.startsWith("/api/listings?")).at(-1);
  return Object.fromEntries(new URL(`http://x${call.path}`).searchParams);
}

const cardOf = (title) => screen.getByRole("link", { name: title }).closest("article");

describe("search", () => {
  it("shows live homes as cards and searches as you type", async () => {
    const calls = mockApi({
      "GET /api/listings": page([PROPERTY_CARD]),
      "GET /api/counties": { body: COUNTIES },
    });
    renderAt("/houses");

    await screen.findByRole("link", { name: PROPERTY_CARD.title });
    const card = within(cardOf(PROPERTY_CARD.title));
    expect(card.getByText("Verified owner")).toBeInTheDocument();
    expect(card.getByText("2 units free")).toBeInTheDocument();
    expect(card.getByText("KES 30,000")).toBeInTheDocument();
    expect(screen.getByText("1 home available")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "borehole");
    await waitFor(() => expect(lastSearch(calls)).toEqual({ q: "borehole", category: "property" }));
    await userEvent.click(screen.getByRole("button", { name: "“borehole”, remove filter" }));

    await waitFor(() => expect(lastSearch(calls)).toEqual({ category: "property" }));
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("");
  });

  it("filters by county, bedrooms and budget, and clears them together", async () => {
    const calls = mockApi({
      "GET /api/listings": page([PROPERTY_CARD]),
      "GET /api/counties": { body: COUNTIES },
    });
    renderAt("/houses");

    await screen.findByRole("option", { name: "Nairobi" });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "County" }), "47");
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    await userEvent.click(screen.getByRole("button", { name: "2" }));
    await userEvent.type(screen.getByLabelText("Maximum"), "50000");

    await waitFor(() =>
      expect(lastSearch(calls)).toEqual({
        county_id: "47",
        bedrooms: "2",
        max_price: "50000",
        category: "property",
      }),
    );
    for (const chip of ["Nairobi", "2 bedrooms", "Up to KES 50,000"]) {
      expect(screen.getByRole("button", { name: `${chip}, remove filter` })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Filters, 2 active" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(lastSearch(calls)).toEqual({ category: "property" }));
    expect(screen.getByLabelText("Maximum")).toHaveValue("");
  });

  it("switches to a map that highlights the card for each pin", async () => {
    mockApi({
      "GET /api/listings": page([PROPERTY_CARD, CHEAPER_CARD]),
      "GET /api/counties": { body: COUNTIES },
    });
    renderAt("/houses");

    await screen.findByRole("link", { name: PROPERTY_CARD.title });
    await userEvent.click(screen.getByRole("button", { name: "Map view" }));

    await userEvent.click(
      await screen.findByRole("button", { name: `Pin ${PROPERTY_CARD.title}` }),
    );
    expect(cardOf(PROPERTY_CARD.title)).toHaveClass("border-gold");
    expect(screen.queryByRole("button", { name: `Pin ${CHEAPER_CARD.title}` })).toBeNull();
    expect(
      screen.getByText("1 listing has no map pin and is shown in the list only."),
    ).toBeInTheDocument();
    expect(localStorage.getItem("tb254.view")).toBe("map");
  });

  it("sorts and pages through results", async () => {
    const calls = mockApi({
      "GET /api/listings": page([PROPERTY_CARD], { pages: 3, total: 30 }),
      "GET /api/counties": { body: [] },
    });
    renderAt("/houses");

    await screen.findByText("30 homes available");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Sort" }), "price_asc");
    await waitFor(() => expect(lastSearch(calls).sort).toBe("price_asc"));
    await userEvent.click(screen.getByRole("button", { name: "2" }));

    await waitFor(() =>
      expect(lastSearch(calls)).toEqual({ sort: "price_asc", page: "2", category: "property" }),
    );
  });

  it("suggests clearing filters when nothing matches, and reports errors", async () => {
    mockApi({
      "GET /api/listings": [
        page([]),
        { status: 500, body: { error: { message: "Something went wrong." } } },
      ],
      "GET /api/counties": { body: [] },
    });
    renderAt("/houses?q=castle");

    expect(await screen.findByRole("heading", { name: "No homes match" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
  });

  it("searches vehicles by type and shows their hire details", async () => {
    const calls = mockApi({
      "GET /api/listings": page([CAR_CARD]),
      "GET /api/counties": { body: [] },
    });
    renderAt("/vehicles");

    await screen.findByRole("link", { name: CAR_CARD.title });
    const card = within(cardOf(CAR_CARD.title));
    expect(card.getByText("automatic")).toBeInTheDocument();
    expect(card.getByText("7 seats")).toBeInTheDocument();
    expect(card.getByText("KES 12,000")).toBeInTheDocument();
    expect(lastSearch(calls).category).toBe("vehicle");

    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    await userEvent.click(screen.getByRole("button", { name: "Motorcycles" }));
    await waitFor(() => expect(lastSearch(calls).category).toBe("motorcycle"));
  });
});

describe("listing page", () => {
  it("shows the full price of the chosen unit, the photos and the map", async () => {
    mockApi({ "GET /api/listings/5": { body: PROPERTY_DETAIL } });
    renderAt("/listings/5");

    expect(await screen.findByRole("heading", { name: PROPERTY_DETAIL.title })).toBeInTheDocument();
    expect(screen.getByText("Landlord Wanjiku")).toBeInTheDocument();
    expect(screen.getByText("ID verified")).toBeInTheDocument();
    const price = within(screen.getByRole("complementary", { name: "Price" }));
    expect(price.getByText("KES 32,500.00")).toBeInTheDocument();
    expect(price.getByText("KES 62,500.00")).toBeInTheDocument();

    expect(price.getByRole("link", { name: /Apply for unit/ })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/account\/apply\/5\?unit=\d+$/),
    );

    await userEvent.click(screen.getByRole("radio", { name: /Unit B2/ }));
    expect(price.getByText("Unit B2, every month")).toBeInTheDocument();
    expect(price.getByRole("link", { name: "Apply for unit B2" })).toBeInTheDocument();
    expect(price.getByText("KES 82,500.00")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show all 5 photos" }));
    expect(screen.getByRole("dialog", { name: "Photo 1 of 5" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(screen.getByRole("dialog", { name: "Photo 2 of 5" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();

    expect(await screen.findByText("Map at -1.2921, 36.7856")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get directions" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/dir/?api=1&destination=-1.2921,36.7856",
    );
    expect(JSON.parse(localStorage.getItem("tb254.recent"))).toEqual([5]);
  });

  it("saves to the shortlist and copies the link", async () => {
    mockApi({ "GET /api/listings/5": { body: PROPERTY_DETAIL } });
    renderAt("/listings/5");

    const save = await screen.findByRole("button", { name: `Save ${PROPERTY_DETAIL.title}` });
    await userEvent.click(save);

    expect(save).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("Saved to your shortlist.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Saved listings, 1" })).toHaveAttribute(
      "href",
      "/saved",
    );
    expect(JSON.parse(localStorage.getItem("tb254.shortlist"))).toEqual([5]);

    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByText("Link copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("http://localhost:3000/listings/5");
  });

  it("sends a first message to the owner, or asks a visitor to sign in", async () => {
    mockApi({ "GET /api/listings/5": { body: PROPERTY_DETAIL } });
    renderAt("/listings/5");
    await userEvent.click(await screen.findByRole("button", { name: "Message the owner" }));
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });

  it("opens the thread after a signed-in renter writes to the owner", async () => {
    const calls = signIn(userWith({ permissions: ["can_rent"] }), {
      "GET /api/listings/5": { body: PROPERTY_DETAIL },
      "POST /api/conversations": { status: 201, body: { id: 7 } },
      "GET /api/conversations?page=1": { body: { items: [], page: 1, pages: 1, total: 0 } },
      "GET /api/conversations/7?page=1": { status: 403, body: { error: { message: "x" } } },
    });
    renderAt("/listings/5");

    await userEvent.click(await screen.findByRole("button", { name: "Message the owner" }));
    const dialog = screen.getByRole("dialog", { name: "Message the owner" });
    const send = within(dialog).getByRole("button", { name: "Send message" });
    expect(send).toBeDisabled();
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Your message" }),
      "Is it still free?",
    );
    await userEvent.click(send);

    expect(await screen.findByText("This conversation is not yours")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "POST").body).toEqual({
      listing_id: 5,
      body: "Is it still free?",
    });
  });

  it("prices a vehicle hire from dates picked around bookings", async () => {
    mockApi({
      "GET /api/listings/8": { body: CAR_DETAIL },
      "GET /api/listings/8/availability": {
        body: {
          start: "2026-12-01",
          end: "2027-01-30",
          booked: [{ start: "2026-12-05", end: "2026-12-08" }],
        },
      },
    });
    renderAt("/listings/8");

    const day = async (name) => screen.findByRole("button", { name });
    expect(await day("Sat 5 Dec, booked")).toBeDisabled();
    expect(screen.getByRole("link", { name: "Choose dates for a price" })).toBeInTheDocument();

    await userEvent.click(await day("Tue 1 Dec"));
    await userEvent.click(await day("Fri 4 Dec"));
    expect(screen.getByText("Tue 1 Dec → Fri 4 Dec · 3 days")).toBeInTheDocument();
    const estimate = within(screen.getByRole("complementary", { name: "Price" }));
    expect(estimate.getByText("KES 10,500.00")).toBeInTheDocument();
    expect(estimate.getByText("KES 20,500.00")).toBeInTheDocument();
    expect(estimate.getByRole("link", { name: "Request these dates" })).toHaveAttribute(
      "href",
      "/account/apply/8?start=2026-12-01&end=2026-12-04",
    );

    await userEvent.click(estimate.getByRole("checkbox", { name: /Add a driver/ }));
    expect(estimate.getByText("Driver, 3 days")).toBeInTheDocument();
    expect(estimate.getByRole("link", { name: "Request these dates" })).toHaveAttribute(
      "href",
      "/account/apply/8?start=2026-12-01&end=2026-12-04&driver=1",
    );
    expect(estimate.getByText("KES 26,500.00")).toBeInTheDocument();

    await userEvent.click(await day("Thu 3 Dec"));
    await userEvent.click(await day("Thu 10 Dec"));
    expect(screen.getByText("Now pick the return day")).toBeInTheDocument();

    await userEvent.click(await day("Mon 21 Dec"));
    expect(screen.getByText("Thu 10 Dec → Mon 21 Dec · 11 days")).toBeInTheDocument();
    expect(estimate.getByText("1 week")).toBeInTheDocument();
    expect(estimate.getByText("Weekly rate saves you KES 3,500")).toBeInTheDocument();
  });

  it("explains when a listing is no longer live", async () => {
    mockApi({ "GET /api/listings/9": { status: 404, body: { error: { message: "Not found." } } } });
    renderAt("/listings/9");

    expect(await screen.findByRole("heading", { name: "Listing not available" })).toBeVisible();
  });
});

describe("shortlist", () => {
  it("compares saved homes and drops one when it is unsaved", async () => {
    localStorage.setItem("tb254.shortlist", JSON.stringify([5, 6]));
    const cheaper = {
      ...PROPERTY_DETAIL,
      id: 6,
      title: CHEAPER_CARD.title,
      town: "Ruaka",
      neighbourhood: null,
      county: { id: 22, name: "Kiambu" },
      photos: [],
      units: [unit(20, "1", 15000)],
    };
    mockApi({
      "GET /api/listings/5": { body: PROPERTY_DETAIL },
      "GET /api/listings/6": { body: cheaper },
    });
    renderAt("/saved");

    const table = await screen.findByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers[0]).toHaveTextContent(PROPERTY_DETAIL.title);
    expect(headers[1]).toHaveTextContent("Lowest price");
    expect(within(table).getByRole("row", { name: /To move in/ })).toHaveTextContent(
      "To move inKES 62,500KES 32,500",
    );

    await userEvent.click(screen.getByRole("button", { name: `Save ${CHEAPER_CARD.title}` }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    expect(screen.queryByRole("link", { name: CHEAPER_CARD.title })).toBeNull();
  });

  it("invites you to save listings when it is empty", () => {
    renderAt("/saved");

    expect(screen.getByRole("heading", { name: "Nothing saved yet" })).toBeInTheDocument();
  });
});

describe("home page", () => {
  it("shows the newest listings and searches from the hero", async () => {
    localStorage.setItem("tb254.recent", JSON.stringify([5]));
    const calls = mockApi({
      "GET /api/listings?category=property&sort=newest": page([PROPERTY_CARD]),
      "GET /api/listings?category=vehicle&sort=newest": page([CAR_CARD, { ...CAR_CARD, id: 9 }]),
      "GET /api/listings/5": { body: PROPERTY_DETAIL },
      "GET /api/listings": page([PROPERTY_CARD]),
      "GET /api/counties": { body: COUNTIES },
    });
    renderAt("/");

    expect(await screen.findByText("1 home live now")).toBeInTheDocument();
    expect(screen.getByText("2 vehicles live now")).toBeInTheDocument();
    const shelf = within(screen.getByRole("region", { name: "Newest homes" }));
    expect(shelf.getByRole("link", { name: PROPERTY_CARD.title })).toHaveAttribute(
      "href",
      "/listings/5",
    );
    expect(await screen.findByRole("heading", { name: "Recently viewed" })).toBeInTheDocument();

    const hero = within(screen.getByRole("search", { name: "Find a rental" }));
    await userEvent.type(hero.getByRole("searchbox", { name: "Keywords" }), "Kilimani");
    await userEvent.selectOptions(hero.getByRole("combobox", { name: "County" }), "47");
    await userEvent.click(hero.getByRole("button", { name: "Search" }));

    expect(await screen.findByRole("heading", { name: "Houses and flats" })).toBeInTheDocument();
    await waitFor(() =>
      expect(lastSearch(calls)).toEqual({ q: "Kilimani", county_id: "47", category: "property" }),
    );
  });
});
