import { BriefcaseBusiness, Building2, Car, House, Mail, Phone, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import { Alert, Button, Checkbox, Field, PasswordField } from "../../components/ui";
import useForm from "../../hooks/useForm";
import { SIGN_UP_ROLES } from "../../utils/labels";
import AuthHeading from "./AuthHeading";

const ROLE_ICONS = {
  renter: House,
  landlord: Building2,
  vehicle_owner: Car,
  agent: BriefcaseBusiness,
};

export default function RegisterPage() {
  const navigate = useNavigate();
  const form = useForm({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role: "renter",
    accept_privacy: false,
    marketing_opt_in: false,
  });

  async function handleSubmit(event) {
    event.preventDefault();
    const result = await form.submit((values) =>
      api("/api/auth/register", { method: "POST", body: values }),
    );
    if (result) navigate(`/verify?email=${encodeURIComponent(result.user.email)}`);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <AuthHeading title="Create your account">
        Already registered?{" "}
        <Link to="/sign-in" className="font-bold text-link">
          Sign in
        </Link>
      </AuthHeading>

      {form.formError && <Alert tone="error">{form.formError}</Alert>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-ink">I want to</legend>
        <div className="grid grid-cols-2 gap-3">
          {SIGN_UP_ROLES.map((role) => {
            const checked = form.values.role === role.value;
            const Icon = ROLE_ICONS[role.value];
            return (
              <label
                key={role.value}
                className={`relative flex cursor-pointer flex-col gap-2 rounded-2xl border-2 p-4 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-link/20 ${
                  checked ? "border-link bg-link/5" : "border-line bg-surface hover:border-sky"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={role.value}
                  checked={checked}
                  onChange={() => form.setValue("role", role.value)}
                  className="sr-only"
                />
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    checked ? "bg-primary text-white" : "bg-subtle text-heading"
                  }`}
                >
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="font-bold text-heading">{role.label}</span>
                <span className="text-xs leading-snug text-muted">{role.hint}</span>
              </label>
            );
          })}
        </div>
        {form.errors.role && (
          <p className="text-sm font-semibold text-danger">{form.errors.role}</p>
        )}
      </fieldset>

      <Field label="Full name" icon={UserRound} autoComplete="name" {...form.field("full_name")} />
      <Field label="Email" icon={Mail} type="email" autoComplete="email" {...form.field("email")} />
      <Field
        label="Mobile number"
        icon={Phone}
        type="tel"
        autoComplete="tel"
        placeholder="0712 345 678"
        hint="We send a code to confirm it."
        {...form.field("phone")}
      />
      <PasswordField
        label="Password"
        autoComplete="new-password"
        hint="At least 8 characters, with a letter and a number."
        meter
        {...form.field("password")}
      />

      <div className="flex flex-col gap-3 rounded-2xl bg-subtle p-4">
        <Checkbox
          label={
            <>
              I have read the{" "}
              <Link to="/privacy" target="_blank" className="font-bold text-link underline">
                privacy notice
              </Link>{" "}
              and agree to how my data is used.
            </>
          }
          {...form.checkbox("accept_privacy")}
        />
        <Checkbox
          label="Send me offers and news (optional)."
          {...form.checkbox("marketing_opt_in")}
        />
      </div>

      <Button type="submit" variant="gold" size="lg" busy={form.busy}>
        Create account
      </Button>
    </form>
  );
}
