import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderAt, signIn, userWith } from "./helpers";

const RENTER = userWith({
  id: 3,
  role: "renter",
  full_name: "Otieno Ouma",
  permissions: ["can_rent"],
});

const LISTING = {
  id: 5,
  category: "property",
  title: "Sunrise Apartments",
  town: "Nairobi",
  cover_url: null,
};

const conversation = (changes = {}) => ({
  id: 1,
  listing: LISTING,
  other: { full_name: "Wanjiku Mwangi", is_verified: true },
  my_side: "renter",
  contacts_unlocked: false,
  unread: 0,
  last_message: {
    id: 2,
    body: "Saturday at 10?",
    mine: false,
    masked: false,
    sender_name: "Wanjiku Mwangi",
    read: false,
    created_at: "2026-12-10T08:00:00Z",
  },
  created_at: "2026-12-09T08:00:00Z",
  last_message_at: "2026-12-10T08:00:00Z",
  ...changes,
});

const message = (id, body, mine, extra = {}) => ({
  id,
  body,
  mine,
  masked: false,
  sender_name: mine ? "Otieno Ouma" : "Wanjiku Mwangi",
  read: true,
  created_at: "2026-12-10T08:00:00Z",
  ...extra,
});

const page = (items) => ({ items, page: 1, pages: 1, total: items.length });

describe("the inbox", () => {
  it("lists conversations with unread counts and opens one", async () => {
    signIn(RENTER, {
      "GET /api/conversations?page=1": {
        body: page([
          conversation({ unread: 2 }),
          conversation({
            id: 2,
            unread: 0,
            other: { full_name: "Mutua Kioko", is_verified: false },
          }),
        ]),
      },
    });
    renderAt("/account/messages");

    const nav = await screen.findByRole("navigation", { name: "Conversations" });
    expect(within(nav).getByText("Wanjiku Mwangi")).toBeInTheDocument();
    expect(within(nav).getByText("2 unread")).toBeInTheDocument();
    expect(within(nav).getAllByText("Sunrise Apartments")).toHaveLength(2);
    expect(screen.getByText("2 unread on this page.")).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: /Mutua Kioko/ })).toHaveAttribute(
      "href",
      "/account/messages/2",
    );
    expect(screen.getByText("Choose a conversation")).toBeInTheDocument();
  });

  it("invites you to browse when there are no conversations", async () => {
    signIn(RENTER, { "GET /api/conversations?page=1": { body: page([]) } });
    renderAt("/account/messages");

    expect(await screen.findByText("No conversations yet")).toBeInTheDocument();
    expect(
      within(screen.getByRole("main")).getByRole("link", { name: "Browse rentals" }),
    ).toHaveAttribute("href", "/houses");
  });

  it("reports a list that cannot load", async () => {
    signIn(RENTER, {
      "GET /api/conversations?page=1": {
        status: 500,
        body: { error: { message: "Something went wrong." } },
      },
    });
    renderAt("/account/messages");

    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
  });

  it("is closed to accounts that cannot rent or manage listings", async () => {
    signIn(userWith({ permissions: ["can_review_listings"] }));
    renderAt("/account/messages");

    expect(
      await screen.findByText("This page is not available to your account"),
    ).toBeInTheDocument();
  });
});

describe("a conversation", () => {
  const routes = (extra = {}) => ({
    "GET /api/conversations?page=1": { body: page([conversation({ unread: 1 })]) },
    "GET /api/conversations/1?page=1": {
      body: {
        conversation: conversation({ unread: 1 }),
        items: [
          message(1, "Is the unit still available?", true),
          message(2, "Saturday at 10?", false),
        ],
        page: 1,
        pages: 1,
        total: 2,
      },
    },
    "POST /api/conversations/1/read": { body: conversation({ unread: 0 }) },
    ...extra,
  });

  it("shows the messages, marks them read and says contact details are hidden", async () => {
    const calls = signIn(RENTER, routes());
    renderAt("/account/messages/1");

    expect(await screen.findByText("Is the unit still available?")).toBeInTheDocument();
    const thread = within(screen.getByRole("region", { name: "Conversation" }));
    expect(thread.getByText("Saturday at 10?")).toBeInTheDocument();
    expect(thread.getByRole("heading", { name: "Wanjiku Mwangi" })).toBeInTheDocument();
    expect(thread.getByText(/stay hidden until you have an agreement/)).toBeInTheDocument();
    expect(thread.getByRole("link", { name: "Sunrise Apartments" })).toHaveAttribute(
      "href",
      "/listings/5",
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === "POST" && c.path === "/api/conversations/1/read")).toBe(
        true,
      ),
    );
  });

  it("sends a reply with Enter and keeps Shift+Enter for new lines", async () => {
    const calls = signIn(
      RENTER,
      routes({
        "POST /api/conversations/1/messages": {
          status: 201,
          body: message(3, "Yes please", true),
        },
      }),
    );
    renderAt("/account/messages/1");

    const box = await screen.findByLabelText("Your reply");
    expect(screen.getByRole("button", { name: /Send/ })).toBeDisabled();
    await userEvent.type(box, "Yes please{Shift>}{Enter}{/Shift}");
    expect(calls.some((c) => c.path.endsWith("/messages"))).toBe(false);
    await userEvent.type(box, "{Enter}");

    expect(await screen.findAllByText(/Yes please/)).not.toHaveLength(0);
    await waitFor(() => expect(box).toHaveValue(""));
    expect(calls.find((c) => c.path.endsWith("/messages")).body.body).toContain("Yes please");
  });

  it("marks hidden contact details on a message", async () => {
    signIn(
      RENTER,
      routes({
        "GET /api/conversations/1?page=1": {
          body: {
            conversation: conversation(),
            items: [
              message(1, "Call me on [hidden until you have an agreement]", false, {
                masked: true,
              }),
            ],
            page: 1,
            pages: 1,
            total: 1,
          },
        },
      }),
    );
    renderAt("/account/messages/1");

    expect(await screen.findByText("Contact details hidden")).toBeInTheDocument();
  });

  it("hides the banner once there is an agreement", async () => {
    signIn(
      RENTER,
      routes({
        "GET /api/conversations/1?page=1": {
          body: {
            conversation: conversation({ contacts_unlocked: true }),
            items: [message(1, "Call me on 0712 345 678", false)],
            page: 1,
            pages: 1,
            total: 1,
          },
        },
      }),
    );
    renderAt("/account/messages/1");

    expect(await screen.findByText("Call me on 0712 345 678")).toBeInTheDocument();
    expect(screen.queryByText(/stay hidden until you have an agreement/)).toBeNull();
  });

  it("loads earlier messages in front of the latest ones", async () => {
    signIn(
      RENTER,
      routes({
        "GET /api/conversations/1?page=1": {
          body: {
            conversation: conversation(),
            items: [message(31, "Latest one", false)],
            page: 1,
            pages: 2,
            total: 31,
          },
        },
        "GET /api/conversations/1?page=2": {
          body: {
            conversation: conversation(),
            items: [message(1, "Very first", true)],
            page: 2,
            pages: 2,
            total: 31,
          },
        },
      }),
    );
    renderAt("/account/messages/1");

    await userEvent.click(await screen.findByRole("button", { name: "Load earlier messages" }));

    const texts = (await screen.findAllByText(/Very first|Latest one/)).map(
      (node) => node.textContent,
    );
    expect(texts).toEqual(["Very first", "Latest one"]);
    expect(screen.queryByRole("button", { name: "Load earlier messages" })).toBeNull();
  });

  it("explains a conversation that is not yours", async () => {
    signIn(RENTER, {
      "GET /api/conversations?page=1": { body: page([conversation()]) },
      "GET /api/conversations/9?page=1": { status: 403, body: { error: { message: "Not yours" } } },
    });
    renderAt("/account/messages/9");

    expect(await screen.findByText("This conversation is not yours")).toBeInTheDocument();
  });
});
