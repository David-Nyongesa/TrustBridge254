import { Bike, CarFront, FileCheck2, Upload } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import { formatKES } from "../../utils/format";
import { Checkbox, Field, Spinner } from "../ui";
import { pinOf } from "./PlaceFields";

export const EMPTY_VEHICLE = {
  category: "car",
  title: "",
  description: "",
  county_id: "",
  town: "",
  neighbourhood: "",
  latitude: "",
  longitude: "",
  registration_no: "",
  make: "",
  model: "",
  year: "",
  transmission: "",
  fuel_type: "",
  seats: "",
  daily_rate: "",
  weekly_rate: "",
  deposit: "",
  self_drive: true,
  with_driver: false,
  driver_daily_rate: "",
  min_driver_age: "23",
  insurance_type: "comprehensive",
  insurance_policy_no: "",
  insurance_expires_on: "",
  insurance_doc_url: "",
};

const LISTING_KEYS = [
  "title",
  "description",
  "county_id",
  "town",
  "neighbourhood",
  "latitude",
  "longitude",
];

export function vehicleValues(listing) {
  const values = { ...EMPTY_VEHICLE, category: listing.category };
  for (const key of LISTING_KEYS) values[key] = listing[key] ?? "";
  values.county_id = String(listing.county.id);
  for (const key of Object.keys(EMPTY_VEHICLE)) {
    if (key in listing.vehicle) {
      const value = listing.vehicle[key];
      values[key] = typeof value === "boolean" ? value : String(value ?? "");
    }
  }
  return values;
}

export function vehicleBody(values, { includeCategory = true } = {}) {
  const blank = (value) => (value === "" ? null : value);
  const number = (value) => (value === "" ? null : Number(value));
  const pin = pinOf(values);
  const body = {
    title: values.title,
    description: blank(values.description.trim()),
    county_id: number(values.county_id),
    town: values.town,
    neighbourhood: blank(values.neighbourhood.trim()),
    latitude: pin?.latitude ?? null,
    longitude: pin?.longitude ?? null,
    vehicle: {
      registration_no: values.registration_no,
      make: values.make,
      model: values.model,
      year: number(values.year),
      transmission: blank(values.transmission),
      fuel_type: blank(values.fuel_type),
      seats: number(values.seats),
      daily_rate: values.daily_rate,
      weekly_rate: blank(values.weekly_rate),
      deposit: values.deposit || "0",
      self_drive: values.self_drive,
      with_driver: values.with_driver,
      driver_daily_rate: values.with_driver ? blank(values.driver_daily_rate) : null,
      min_driver_age: number(values.min_driver_age),
      insurance_type: values.insurance_type,
      insurance_policy_no: values.insurance_policy_no,
      insurance_expires_on: values.insurance_expires_on,
      insurance_doc_url: values.insurance_doc_url,
    },
  };
  if (includeCategory) body.category = values.category;
  return body;
}

const vehicleField = (form) => (name) => ({
  ...form.field(name),
  error: form.errors.vehicle?.[name],
});

const CATEGORIES = [
  ["car", "Car", CarFront],
  ["motorcycle", "Motorcycle", Bike],
];

export function VehicleBasics({ form, isNew }) {
  const v = vehicleField(form);
  return (
    <div className="flex flex-col gap-5">
      {isNew && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Type</legend>
          <div className="grid grid-cols-2 gap-3">
            {CATEGORIES.map(([value, label, Icon]) => {
              const checked = form.values.category === value;
              return (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-4 font-bold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-link/20 ${
                    checked ? "border-link bg-link/5 text-heading" : "border-line text-ink"
                  }`}
                >
                  <input
                    type="radio"
                    name="category"
                    value={value}
                    checked={checked}
                    onChange={() => form.setValue("category", value)}
                    className="sr-only"
                  />
                  <Icon size={22} aria-hidden="true" className="text-accent" />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <Field label="Title" placeholder="Toyota Axio 2016, self-drive" {...form.field("title")} />
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Registration" placeholder="KDK 123A" {...v("registration_no")} />
        <Field label="Make" placeholder="Toyota" {...v("make")} />
        <Field label="Model" placeholder="Axio" {...v("model")} />
        <Field label="Year" type="number" {...v("year")} />
        <Field as="select" label="Transmission" {...v("transmission")}>
          <option value="">Not set</option>
          <option value="automatic">Automatic</option>
          <option value="manual">Manual</option>
        </Field>
        <Field as="select" label="Fuel" {...v("fuel_type")}>
          <option value="">Not set</option>
          <option value="petrol">Petrol</option>
          <option value="diesel">Diesel</option>
          <option value="hybrid">Hybrid</option>
          <option value="electric">Electric</option>
        </Field>
        <Field label="Seats" type="number" {...v("seats")} />
        <Field label="Minimum driver age" type="number" {...v("min_driver_age")} />
      </div>
      <Field as="textarea" rows={3} label="Description" {...form.field("description")} />
    </div>
  );
}

export function VehiclePricing({ form }) {
  const v = vehicleField(form);
  const daily = Number(form.values.daily_rate) || 0;
  const weekly = Number(form.values.weekly_rate) || 0;
  const saving = weekly && daily ? Math.round((1 - weekly / (daily * 7)) * 100) : 0;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Daily rate (KES)" inputMode="decimal" {...v("daily_rate")} />
        <Field
          label="Weekly rate (KES)"
          inputMode="decimal"
          hint={saving > 0 ? `${saving}% less than 7 single days` : "Optional"}
          {...v("weekly_rate")}
        />
        <Field label="Refundable deposit (KES)" inputMode="decimal" {...v("deposit")} />
      </div>
      <div className="flex flex-col gap-3 rounded-2xl bg-subtle p-4">
        <Checkbox label="Self-drive" {...form.checkbox("self_drive")} />
        <Checkbox
          label="With a driver"
          {...form.checkbox("with_driver")}
          error={form.errors.vehicle?.with_driver}
        />
        {form.values.with_driver && (
          <Field
            label="Driver's daily rate (KES)"
            inputMode="decimal"
            {...v("driver_daily_rate")}
          />
        )}
      </div>
      {daily > 0 && (
        <p className="text-sm text-muted">
          A 3-day self-drive hire costs the renter{" "}
          <b className="text-ink">{formatKES(daily * 3)}</b> plus the refundable deposit.
        </p>
      )}
    </div>
  );
}

export function VehicleInsurance({ form }) {
  const v = vehicleField(form);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = form.values.insurance_doc_url;

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    setBusy(true);
    setError("");
    try {
      const uploaded = await api("/api/uploads/insurance", { method: "POST", body });
      form.setValue("insurance_doc_url", uploaded.url);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const fileError = error || form.errors.vehicle?.insurance_doc_url;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Field as="select" label="Cover" {...v("insurance_type")}>
          <option value="comprehensive">Comprehensive</option>
          <option value="third_party">Third party</option>
        </Field>
        <Field label="Policy number" {...v("insurance_policy_no")} />
        <Field label="Valid until" type="date" {...v("insurance_expires_on")} />
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed border-line bg-subtle p-5">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
            url ? "bg-ok text-ok-ink" : "bg-surface text-accent"
          }`}
        >
          {url ? (
            <FileCheck2 size={24} aria-hidden="true" />
          ) : (
            <Upload size={22} aria-hidden="true" />
          )}
        </span>
        <div className="flex-1">
          <p className="font-bold text-ink">Insurance certificate</p>
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold text-link"
            >
              View uploaded certificate
            </a>
          ) : (
            <p className="text-sm text-muted">PDF or photo, up to 5 MB. Renters never see it.</p>
          )}
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-surface px-4 font-bold text-heading ring-1 ring-line hover:bg-canvas has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-link">
          {busy && <Spinner />}
          {url ? "Replace certificate" : "Upload certificate"}
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={upload}
            disabled={busy}
          />
        </label>
      </div>
      {fileError && <p className="text-sm font-semibold text-danger">{fileError}</p>}
    </div>
  );
}
