import { formatKES } from "../../utils/format";
import { UNIT_TYPES } from "../../utils/labels";
import { Field } from "../ui";

export const EMPTY_UNIT = {
  code: "",
  unit_type: "1br",
  bedrooms: "",
  bathrooms: "",
  monthly_rent: "",
  deposit: "",
  service_charge: "",
};

export function unitValues(unit) {
  return Object.fromEntries(Object.keys(EMPTY_UNIT).map((key) => [key, String(unit[key] ?? "")]));
}

export function unitBody(values) {
  const number = (value) => (value === "" ? null : Number(value));
  return {
    code: values.code,
    unit_type: values.unit_type,
    bedrooms: number(values.bedrooms),
    bathrooms: number(values.bathrooms),
    monthly_rent: values.monthly_rent,
    deposit: values.deposit || "0",
    service_charge: values.service_charge || "0",
  };
}

export function unitTotals(values) {
  const amount = (value) => Number(value) || 0;
  const monthly = amount(values.monthly_rent) + amount(values.service_charge);
  return { monthly, moveIn: monthly + amount(values.deposit) };
}

export default function UnitFields({ values, errors = {}, onChange }) {
  const bind = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => onChange(name, event.target.value),
  });
  const totals = unitTotals(values);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Unit code" placeholder="A4" {...bind("code")} />
        <Field as="select" label="Type" {...bind("unit_type")}>
          {Object.entries(UNIT_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Field>
        <Field label="Bedrooms" type="number" min="0" {...bind("bedrooms")} />
        <Field label="Bathrooms" type="number" min="0" {...bind("bathrooms")} />
        <Field label="Monthly rent (KES)" inputMode="decimal" {...bind("monthly_rent")} />
        <Field label="Deposit (KES)" inputMode="decimal" {...bind("deposit")} />
        <Field label="Service charge (KES)" inputMode="decimal" {...bind("service_charge")} />
        <div className="flex flex-col justify-end rounded-xl bg-subtle px-4 py-2.5 text-sm">
          <span className="text-muted">Renter pays monthly</span>
          <span className="font-extrabold text-heading">{formatKES(totals.monthly)}</span>
          <span className="text-muted">
            To move in: <b className="text-ink">{formatKES(totals.moveIn)}</b>
          </span>
        </div>
      </div>
    </div>
  );
}
