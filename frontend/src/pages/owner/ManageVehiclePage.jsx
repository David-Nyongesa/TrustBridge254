import { Images, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { api } from "../../api/client";
import ListingHeader from "../../components/listings/ListingHeader";
import PhotoManager from "../../components/listings/PhotoManager";
import PlaceFields from "../../components/listings/PlaceFields";
import {
  VehicleBasics,
  vehicleBody,
  VehicleInsurance,
  VehiclePricing,
  vehicleValues,
} from "../../components/listings/VehicleFields";
import { Forbidden } from "../../components/RequireAuth";
import Tabs from "../../components/Tabs";
import { Alert, Button, Card, Loading } from "../../components/ui";
import useForm from "../../hooks/useForm";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";

function DetailsForm({ listing, onSaved, disabled }) {
  const form = useForm(vehicleValues(listing));

  async function handleSubmit(event) {
    event.preventDefault();
    const updated = await form.submit((values) =>
      api(`/api/vehicles/${listing.id}`, {
        method: "PATCH",
        body: vehicleBody(values, { includeCategory: false }),
      }),
    );
    if (updated) {
      onSaved(updated);
      toast.success("Details saved.");
    }
  }

  const section = (title, children) => (
    <section className="flex flex-col gap-4">
      <h3 className="font-bold text-heading">{title}</h3>
      {children}
    </section>
  );

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
        {form.formError && <Alert tone="error">{form.formError}</Alert>}
        <fieldset disabled={disabled} className="flex flex-col gap-8">
          {section("Vehicle", <VehicleBasics form={form} />)}
          {section("Prices", <VehiclePricing form={form} />)}
          {section("Insurance", <VehicleInsurance form={form} />)}
          {section("Pick-up", <PlaceFields form={form} areaLabel="Pick-up area" />)}
        </fieldset>
        {!disabled && (
          <Button type="submit" variant="gold" busy={form.busy} className="w-fit">
            Save details
          </Button>
        )}
      </form>
    </Card>
  );
}

export default function ManageVehiclePage() {
  const { id } = useParams();
  const vehicle = useResource(`/api/vehicles/${id}`);
  const [tab, setTab] = useState("photos");

  if (vehicle.error?.status === 403) return <Forbidden />;
  if (vehicle.error) return <Alert tone="error">{vehicle.error.message}</Alert>;
  if (!vehicle.data) return <Loading rows={6} />;

  const listing = vehicle.data;
  const archived = listing.status === "archived";
  const update = (changes) => vehicle.setData({ ...listing, ...changes });

  return (
    <div className="flex flex-col gap-6">
      <ListingHeader
        eyebrow={listing.category === "car" ? "Car" : "Motorcycle"}
        listing={listing}
        subtitle={`${listing.vehicle.registration_no} · ${listing.town}, ${listing.county.name}`}
        onChange={update}
      />
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          {
            id: "photos",
            label: "Photos",
            icon: Images,
            count: listing.photos.length,
            render: () => (
              <PhotoManager
                listingId={listing.id}
                photos={listing.photos}
                disabled={archived}
                onChange={(photos) => update({ photos })}
              />
            ),
          },
          {
            id: "details",
            label: "Details",
            icon: SlidersHorizontal,
            render: () => <DetailsForm listing={listing} onSaved={update} disabled={archived} />,
          },
        ]}
      />
    </div>
  );
}
