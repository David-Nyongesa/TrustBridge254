import { Images, LayoutList, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { api } from "../../api/client";
import ListingHeader from "../../components/listings/ListingHeader";
import PhotoManager from "../../components/listings/PhotoManager";
import PlaceFields from "../../components/listings/PlaceFields";
import PropertyBasics, {
  propertyBody,
  propertyValues,
} from "../../components/listings/PropertyFields";
import UnitsEditor from "../../components/listings/UnitsEditor";
import { Forbidden } from "../../components/RequireAuth";
import Tabs from "../../components/Tabs";
import { Alert, Button, Card, Loading } from "../../components/ui";
import useForm from "../../hooks/useForm";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";

function DetailsForm({ listing, onSaved, disabled }) {
  const form = useForm(propertyValues(listing));

  async function handleSubmit(event) {
    event.preventDefault();
    const updated = await form.submit((values) =>
      api(`/api/properties/${listing.id}`, { method: "PATCH", body: propertyBody(values) }),
    );
    if (updated) {
      onSaved(updated);
      toast.success("Details saved.");
    }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        {form.formError && <Alert tone="error">{form.formError}</Alert>}
        <fieldset disabled={disabled} className="flex flex-col gap-6">
          <PropertyBasics form={form} />
          <PlaceFields form={form} />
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

export default function ManagePropertyPage() {
  const { id } = useParams();
  const property = useResource(`/api/properties/${id}`);
  const [tab, setTab] = useState("photos");

  if (property.error?.status === 403) return <Forbidden />;
  if (property.error) return <Alert tone="error">{property.error.message}</Alert>;
  if (!property.data) return <Loading rows={6} />;

  const listing = property.data;
  const archived = listing.status === "archived";
  const update = (changes) => property.setData({ ...listing, ...changes });

  return (
    <div className="flex flex-col gap-6">
      <ListingHeader
        eyebrow="Property"
        listing={listing}
        subtitle={[listing.neighbourhood, listing.town, listing.county.name]
          .filter(Boolean)
          .join(", ")}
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
            id: "units",
            label: "Units",
            icon: LayoutList,
            count: listing.units.length,
            render: () => (
              <UnitsEditor
                listingId={listing.id}
                units={listing.units}
                disabled={archived}
                onChange={(units) => update({ units })}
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
