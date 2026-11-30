import { Building, Store } from "lucide-react";

import { Field } from "../ui";
import { pinOf } from "./PlaceFields";

export const EMPTY_PROPERTY = {
  title: "",
  description: "",
  county_id: "",
  town: "",
  neighbourhood: "",
  property_use: "residential",
  latitude: "",
  longitude: "",
};

export function propertyValues(listing) {
  return Object.fromEntries(
    Object.keys(EMPTY_PROPERTY).map((key) => [
      key,
      key === "county_id" ? String(listing.county.id) : (listing[key] ?? ""),
    ]),
  );
}

export function propertyBody(values) {
  const pin = pinOf(values);
  return {
    ...values,
    county_id: Number(values.county_id) || null,
    description: values.description.trim() || null,
    neighbourhood: values.neighbourhood.trim() || null,
    latitude: pin?.latitude ?? null,
    longitude: pin?.longitude ?? null,
  };
}

const USES = [
  ["residential", "Residential", "Homes, flats and rooms", Building],
  ["commercial", "Commercial", "Offices, shops and stores", Store],
];

export default function PropertyBasics({ form }) {
  return (
    <div className="flex flex-col gap-5">
      <Field label="Title" placeholder="Riverside Court, Westlands" {...form.field("title")} />
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Use</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {USES.map(([value, label, hint, Icon]) => {
            const checked = form.values.property_use === value;
            return (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-4 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-link/20 ${
                  checked ? "border-link bg-link/5" : "border-line"
                }`}
              >
                <input
                  type="radio"
                  name="property_use"
                  value={value}
                  checked={checked}
                  onChange={() => form.setValue("property_use", value)}
                  className="sr-only"
                />
                <Icon size={22} aria-hidden="true" className="text-accent" />
                <span>
                  <span className="block font-bold text-heading">{label}</span>
                  <span className="text-sm text-muted">{hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <Field
        as="textarea"
        rows={5}
        label="Description"
        hint="Parking, water, security, rules: what a renter should know."
        {...form.field("description")}
      />
    </div>
  );
}
