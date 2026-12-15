import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { LANDLORD, mockApi, renderAt, signIn, userWith } from "./helpers";

const SESSION = { access_token: "access-2", refresh_token: "refresh-2", user: LANDLORD };

describe("registration", () => {
  it("sends the chosen role and consent, then asks for the codes", async () => {
    const calls = mockApi({
      "POST /api/auth/register": { status: 201, body: { message: "ok", user: LANDLORD } },
    });
    renderAt("/register");

    await userEvent.click(screen.getByText("Landlord"));
    await userEvent.type(screen.getByLabelText("Full name"), "Wanjiku Mwangi");
    await userEvent.type(screen.getByLabelText("Email"), "wanjiku@test.com");
    await userEvent.type(screen.getByLabelText("Mobile number"), "0711 000 001");
    await userEvent.type(screen.getByLabelText("Password"), "Nairobi2026");
    await userEvent.click(screen.getByRole("checkbox", { name: /privacy notice/ }));
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByRole("heading", { name: "Confirm your phone and email" }),
    ).toBeInTheDocument();
    expect(calls[0].body).toMatchObject({
      role: "landlord",
      phone: "0711 000 001",
      accept_privacy: true,
      marketing_opt_in: false,
    });
  });

  it("shows the API's field messages next to the fields", async () => {
    mockApi({
      "POST /api/auth/register": {
        status: 422,
        body: {
          error: {
            message: "Some fields are invalid.",
            details: { phone: ["Enter a Kenyan mobile number such as 0712 345 678."] },
          },
        },
      },
    });
    renderAt("/register");

    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Some fields are invalid.");
    expect(screen.getByLabelText("Mobile number")).toHaveAccessibleDescription(
      "Enter a Kenyan mobile number such as 0712 345 678.",
    );
  });

  it("confirms the phone with the SMS code", async () => {
    const calls = mockApi({ "POST /api/auth/verify-phone": { body: { message: "ok" } } });
    renderAt("/verify?email=wanjiku%40test.com");

    await userEvent.type(screen.getByLabelText("SMS code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm phone" }));

    expect(await screen.findByRole("heading", { name: "Phone confirmed" })).toBeInTheDocument();
    expect(calls[0].body).toEqual({ email: "wanjiku@test.com", code: "123456" });
  });

  it("confirms the email from the link", async () => {
    const calls = mockApi({ "POST /api/auth/verify-email": { body: { message: "ok" } } });
    renderAt("/verify-email?token=abc");

    expect(await screen.findByText("Email confirmed. Thank you.")).toBeInTheDocument();
    expect(calls[0].body).toEqual({ token: "abc" });
  });
});

describe("sign-in", () => {
  it("takes the password, then the code, then opens the account", async () => {
    mockApi({
      "POST /api/auth/login": {
        status: 202,
        body: { message: "We sent a 6-digit code to 0711 *** 001.", channel: "sms", resend_in: 60 },
      },
      "POST /api/auth/login/verify": { body: SESSION },
    });
    renderAt("/sign-in");

    await userEvent.type(screen.getByLabelText("Email"), "wanjiku@test.com");
    await userEvent.type(screen.getByLabelText("Password"), "Secret123!");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/0711 \*\*\* 001/)).toBeInTheDocument();
    expect(screen.getByText("You can ask for a new code in 1:00")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Sign-in code"), "654321");
    await userEvent.click(screen.getByRole("button", { name: "Verify and sign in" }));

    expect(await screen.findByRole("heading", { name: /Wanjiku$/ })).toBeInTheDocument();
    expect(localStorage.getItem("tb254.access")).toBe("access-2");
    expect(localStorage.getItem("tb254.refresh")).toBe("refresh-2");
  });

  it("shows the API's message for a wrong password", async () => {
    mockApi({
      "POST /api/auth/login": {
        status: 401,
        body: { error: { message: "Incorrect email or password." } },
      },
    });
    renderAt("/sign-in");

    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
  });

  it("sends visitors to sign-in and back to the page they wanted", async () => {
    mockApi({
      "POST /api/auth/login": {
        status: 202,
        body: { message: "Sent.", channel: "sms", resend_in: 60 },
      },
      "POST /api/auth/login/verify": { body: SESSION },
    });
    renderAt("/account/profile");

    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.type(await screen.findByLabelText("Sign-in code"), "111111");
    await userEvent.click(screen.getByRole("button", { name: "Verify and sign in" }));

    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
  });
});

describe("session", () => {
  it("refreshes an expired access token once and retries", async () => {
    const calls = signIn(LANDLORD, {
      "GET /api/me": [
        { status: 401, body: { error: { message: "Your session has expired." } } },
        { body: LANDLORD },
      ],
      "POST /api/auth/refresh": { body: SESSION },
    });
    renderAt("/account");

    expect(await screen.findByRole("heading", { name: /Wanjiku$/ })).toBeInTheDocument();
    expect(
      calls
        .api()
        .slice(0, 3)
        .map((c) => `${c.method} ${c.path}`),
    ).toEqual(["GET /api/me", "POST /api/auth/refresh", "GET /api/me"]);
    expect(calls[1].headers.Authorization).toBe("Bearer refresh-1");
    expect(calls[2].headers.Authorization).toBe("Bearer access-2");
  });

  it("signs the user out when the refresh token is no longer valid", async () => {
    signIn(LANDLORD, {
      "GET /api/me": { status: 401, body: { error: { message: "Expired." } } },
      "POST /api/auth/refresh": { status: 401, body: { error: { message: "Ended." } } },
    });
    renderAt("/account");

    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(localStorage.getItem("tb254.refresh")).toBeNull();
  });

  it("signs out, revoking both tokens", async () => {
    const calls = signIn(LANDLORD, { "POST /api/auth/logout": { body: { message: "ok" } } });
    renderAt("/account");

    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(calls.api().at(-1).body).toEqual({ refresh_token: "refresh-1" });
    expect(localStorage.getItem("tb254.access")).toBeNull();
  });
});

describe("account", () => {
  it("shows a role-aware sidebar", async () => {
    signIn(
      userWith({
        role: "renter",
        full_name: "Otieno Ouma",
        permissions: ["can_rent", "can_submit_identity"],
      }),
    );
    renderAt("/account");

    const nav = await screen.findByRole("navigation", { name: "Account" });
    const labels = [...nav.querySelectorAll("a")].map((a) => a.textContent);
    expect(labels).toEqual([
      "Overview",
      "My rentals",
      "Messages",
      "Verify identity",
      "Profile",
      "Browse rentals",
    ]);
    expect(within(screen.getByRole("complementary")).getByText("Renter")).toBeInTheDocument();
  });

  it("saves the payout number and clears it when left empty", async () => {
    const calls = signIn(LANDLORD, {
      "PATCH /api/me": ({ body }) => ({ body: { ...LANDLORD, payout_phone: body.payout_phone } }),
    });
    renderAt("/account/profile");

    const payout = await screen.findByLabelText("M-Pesa payout number");
    await userEvent.type(payout, "0722 111 222");
    await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Profile saved.")).toBeInTheDocument();
    expect(calls.api().at(-1).body.payout_phone).toBe("0722 111 222");

    await userEvent.clear(payout);
    await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(calls.api().at(-1).body.payout_phone).toBeNull());
  });

  it("asks for the SMS code when the phone is not confirmed", async () => {
    signIn(userWith({ phone_verified: false }));
    renderAt("/account/profile");

    expect(await screen.findByText("Enter the code we sent to 0711 000 001.")).toBeInTheDocument();
  });

  it("changes the password and keeps the new tokens", async () => {
    signIn(LANDLORD, { "POST /api/me/password": { body: SESSION } });
    renderAt("/account/profile");

    await userEvent.type(await screen.findByLabelText("Current password"), "Secret123!");
    await userEvent.type(screen.getByLabelText("New password"), "Changed2026");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(
      await screen.findByText("Password changed. Other devices are signed out."),
    ).toBeInTheDocument();
    expect(localStorage.getItem("tb254.access")).toBe("access-2");
  });
});
