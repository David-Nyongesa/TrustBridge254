import { KeyRound, Phone, UserRound, Wallet } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";

import { api } from "../../api/client";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  CodeField,
  Field,
  PageTitle,
  PasswordField,
} from "../../components/ui";
import useForm from "../../hooks/useForm";
import { toast } from "../../lib/toast";
import { selectUser, startSession, userUpdated } from "../../store/authSlice";
import { formatPhone } from "../../utils/format";
import { ROLE_LABELS } from "../../utils/labels";

function PhoneCode({ user, onConfirmed }) {
  const form = useForm({ code: "" });

  async function handleSubmit(event) {
    event.preventDefault();
    const result = await form.submit(({ code }) =>
      api("/api/auth/verify-phone", { method: "POST", body: { email: user.email, code } }),
    );
    if (result) {
      toast.success("Phone number confirmed.");
      onConfirmed();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-4 rounded-2xl border border-gold/40 bg-gold-tint p-5"
    >
      <p className="font-semibold">Enter the code we sent to {formatPhone(user.phone)}.</p>
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      <CodeField label="SMS code" {...form.field("code")} />
      <Button type="submit" busy={form.busy}>
        Confirm phone
      </Button>
    </form>
  );
}

function ProfileForm({ user }) {
  const dispatch = useDispatch();
  const form = useForm({
    full_name: user.full_name,
    phone: formatPhone(user.phone),
    payout_phone: user.payout_phone ? formatPhone(user.payout_phone) : "",
    marketing_opt_in: user.marketing_opt_in,
  });

  async function handleSubmit(event) {
    event.preventDefault();
    const updated = await form.submit((values) =>
      api("/api/me", {
        method: "PATCH",
        body: { ...values, payout_phone: values.payout_phone.trim() || null },
      }),
    );
    if (updated) {
      dispatch(userUpdated(updated));
      toast.success("Profile saved.");
    }
  }

  async function reload() {
    dispatch(userUpdated(await api("/api/me")));
  }

  return (
    <Card aria-labelledby="details-title">
      <h2 id="details-title" className="text-lg font-bold text-heading">
        Your details
      </h2>
      <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-5 md:grid-cols-2">
        {form.formError && (
          <div className="md:col-span-2">
            <Alert tone="error">{form.formError}</Alert>
          </div>
        )}
        <Field
          label="Full name"
          icon={UserRound}
          autoComplete="name"
          {...form.field("full_name")}
        />
        <Field label="Email" value={user.email} disabled hint="Contact support to change it." />
        <Field
          label="Mobile number"
          icon={Phone}
          type="tel"
          hint="Changing it sends a new code to confirm."
          {...form.field("phone")}
        />
        <Field
          label="M-Pesa payout number"
          icon={Wallet}
          type="tel"
          placeholder="0712 345 678"
          hint="Where we send rent and hire payouts. Leave empty to use your mobile number."
          {...form.field("payout_phone")}
        />
        <div className="md:col-span-2">
          <Checkbox label="Send me offers and news." {...form.checkbox("marketing_opt_in")} />
        </div>
        <Button type="submit" variant="gold" busy={form.busy} className="w-fit">
          Save profile
        </Button>
      </form>
      {!user.phone_verified && (
        <div className="mt-6">
          <PhoneCode user={user} onConfirmed={reload} />
        </div>
      )}
    </Card>
  );
}

function PasswordForm() {
  const dispatch = useDispatch();
  const form = useForm({ current_password: "", new_password: "" });

  async function handleSubmit(event) {
    event.preventDefault();
    const session = await form.submit((values) =>
      api("/api/me/password", { method: "POST", body: values }),
    );
    if (session) {
      dispatch(startSession(session));
      form.setValues({ current_password: "", new_password: "" });
      toast.success("Password changed. Other devices are signed out.");
    }
  }

  return (
    <Card aria-labelledby="password-title">
      <h2 id="password-title" className="flex items-center gap-2 text-lg font-bold text-heading">
        <KeyRound size={20} aria-hidden="true" className="text-accent" /> Password
      </h2>
      <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-5 md:grid-cols-2">
        {form.formError && (
          <div className="md:col-span-2">
            <Alert tone="error">{form.formError}</Alert>
          </div>
        )}
        <PasswordField
          label="Current password"
          autoComplete="current-password"
          {...form.field("current_password")}
        />
        <PasswordField
          label="New password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          meter
          {...form.field("new_password")}
        />
        <Button type="submit" variant="outline" busy={form.busy} className="w-fit">
          Change password
        </Button>
      </form>
    </Card>
  );
}

export default function ProfilePage() {
  const user = useSelector(selectUser);
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle title="Profile" />
      <Card className="flex flex-wrap items-center gap-5">
        <Avatar name={user.full_name} size="h-16 w-16 text-xl" />
        <div className="flex-1">
          <p className="text-xl font-extrabold text-heading">{user.full_name}</p>
          <p className="text-muted">{user.email}</p>
        </div>
        <Badge tone="royal">{ROLE_LABELS[user.role]}</Badge>
      </Card>
      <ProfileForm user={user} />
      <PasswordForm />
    </div>
  );
}
