import { lazy, Suspense } from "react";

import { Field, Skeleton } from "../ui";
import CountySelect from "./CountySelect";

const LocationPicker = lazy(() => import("../maps/LocationPicker"));

export function pinOf(values) {
  return values.latitude === "" || values.latitude == null
    ? null
    : { latitude: Number(values.latitude), longitude: Number(values.longitude) };
}

export default function PlaceFields({ form, areaLabel = "Neighbourhood" }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-3">
        <CountySelect {...form.field("county_id")} />
        <Field label="Town" placeholder="Nairobi" {...form.field("town")} />
        <Field label={areaLabel} placeholder="Westlands" {...form.field("neighbourhood")} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold text-ink">
          Map pin <span className="font-normal text-muted">(optional, helps renters find you)</span>
        </p>
        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
          <LocationPicker
            value={pinOf(form.values)}
            onChange={(pin) =>
              form.setValues((values) => ({
                ...values,
                latitude: pin ? pin.latitude : "",
                longitude: pin ? pin.longitude : "",
              }))
            }
          />
        </Suspense>
        {form.errors.latitude && (
          <p className="text-sm font-semibold text-danger">{form.errors.latitude}</p>
        )}
      </div>
    </div>
  );
}
