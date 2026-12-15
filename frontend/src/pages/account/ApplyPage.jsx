import { CarFront, CircleAlert, FileUp } from "lucide-react";
import { useState } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { api } from "../../api/client";
import DropZone from "../../components/DropZone";
import FeeSummary from "../../components/rentals/FeeSummary";
import { ListingStrip } from "../../components/rentals/Detail";
import Wizard from "../../components/Wizard";
import { Alert, Card, Checkbox, EmptyState, Field, PageTitle, Skeleton } from "../../components/ui";
import useForm from "../../hooks/useForm";
import useQuote from "../../hooks/useQuote";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { selectUser } from "../../store/authSlice";
import { UNIT_TYPES } from "../../utils/labels";

const today = () => new Date().toISOString().slice(0, 10);

function UploadedFile({ name, progress }) {
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-ok p-3 text-sm font-bold text-ok-ink">
      <FileUp size={18} aria-hidden="true" />
      {progress < 100 ? `Uploading ${name}… ${progress}%` : `${name} uploaded privately`}
    </p>
  );
}

export default function ApplyPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const user = useSelector(selectUser);
  const listing = useResource(`/api/listings/${id}`);
  const item = listing.data;
  const isProperty = item?.category === "property";

  const form = useForm({
    unit_id: params.get("unit") || "",
    start_date: params.get("start") || "",
    end_date: params.get("end") || "",
    with_driver: params.get("driver") === "1",
    occupants: "",
    message: "",
    licence_url: "",
    licence_expires_on: "",
    driver_birth_date: "",
  });
  const [licence, setLicence] = useState(null);
  const { values } = form;

  const quote = useQuote(
    id,
    isProperty
      ? { unit_id: values.unit_id, start_date: values.start_date }
      : {
          start_date: values.start_date,
          end_date: values.end_date,
          with_driver: values.with_driver,
        },
    isProperty ? Boolean(values.unit_id) : Boolean(values.start_date && values.end_date),
  );

  async function uploadLicence(files) {
    const [file] = files;
    setLicence({ name: file.name, progress: 0 });
    const body = new FormData();
    body.append("file", file);
    try {
      const result = await api("/api/uploads/licence", {
        method: "POST",
        body,
        onProgress: (progress) => setLicence({ name: file.name, progress }),
      });
      form.setValue("licence_url", result.url);
      setLicence({ name: file.name, progress: 100 });
    } catch (error) {
      setLicence(null);
      toast.error(error.message);
    }
  }

  function submit() {
    return form.submit(async () => {
      const body = {
        listing_id: Number(id),
        start_date: values.start_date,
        message: values.message || null,
      };
      if (isProperty) {
        body.unit_id = Number(values.unit_id) || null;
        body.occupants = values.occupants ? Number(values.occupants) : null;
      } else {
        body.end_date = values.end_date;
        body.with_driver = values.with_driver;
        if (!values.with_driver) {
          body.licence_url = values.licence_url || null;
          body.licence_expires_on = values.licence_expires_on || null;
          body.driver_birth_date = values.driver_birth_date || null;
        }
      }
      const created = await api("/api/rental-requests", { method: "POST", body });
      toast.success(isProperty ? "Application sent to the owner." : "Booking request sent.");
      navigate(`/account/rentals/requests/${created.id}`);
    });
  }

  if (listing.error) {
    return (
      <EmptyState icon={CircleAlert} title="This listing is not available">
        It may have been rented out or paused by the owner.{" "}
        <Link to="/houses" className="font-bold text-link underline">
          Search other listings
        </Link>
      </EmptyState>
    );
  }
  if (!item) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  const vehicle = item.vehicle;
  const steps = isProperty
    ? [
        {
          title: "Your move",
          description: "Choose the unit and the day you would like to move in.",
          fields: ["unit_id", "start_date", "occupants"],
          render: () => (
            <>
              <Field as="select" label="Unit" {...form.field("unit_id")}>
                <option value="">Choose a unit</option>
                {item.units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.code} · {UNIT_TYPES[unit.unit_type]}
                  </option>
                ))}
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  type="date"
                  label="Move-in date"
                  min={today()}
                  {...form.field("start_date")}
                />
                <Field
                  type="number"
                  min="1"
                  max="20"
                  label="People moving in"
                  {...form.field("occupants")}
                />
              </div>
            </>
          ),
        },
        {
          title: "Review and send",
          description: "The owner sees your name, your verified badge and this note.",
          fields: ["message"],
          render: () => (
            <>
              <FeeSummary {...quote} totalLabel="To move in" />
              <Field
                as="textarea"
                rows={4}
                label="Note to the owner (optional)"
                placeholder="Tell the owner a little about yourself."
                {...form.field("message")}
              />
            </>
          ),
        },
      ]
    : [
        {
          title: "Dates",
          description: "Pick up the vehicle on the first day and return it on the last.",
          fields: ["start_date", "end_date", "with_driver"],
          render: () => (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  type="date"
                  label="Pick-up day"
                  min={today()}
                  {...form.field("start_date")}
                />
                <Field
                  type="date"
                  label="Return day"
                  min={values.start_date || today()}
                  {...form.field("end_date")}
                />
              </div>
              {vehicle.with_driver && vehicle.self_drive && (
                <Checkbox label="Hire with a driver" {...form.checkbox("with_driver")} />
              )}
              {!vehicle.self_drive && (
                <Alert tone="info">This vehicle is only hired out with a driver.</Alert>
              )}
            </>
          ),
        },
        {
          title: "The driver",
          description: values.with_driver
            ? "The owner provides the driver, so you do not need a licence."
            : `The driver must be at least ${vehicle.min_driver_age} on the pick-up day.`,
          fields: ["licence_url", "licence_expires_on", "driver_birth_date"],
          render: () =>
            values.with_driver ? (
              <Alert tone="info">Nothing to add here. Continue to review.</Alert>
            ) : (
              <>
                <DropZone
                  label="Driving licence"
                  hint="Photo or PDF, up to 5 MB. Only TrustBridge254 can open it."
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  name="licence"
                  onFiles={uploadLicence}
                />
                {form.errors.licence_url && (
                  <p className="text-sm font-semibold text-danger">{form.errors.licence_url}</p>
                )}
                {licence && <UploadedFile {...licence} />}
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field
                    type="date"
                    label="Licence expires on"
                    {...form.field("licence_expires_on")}
                  />
                  <Field type="date" label="Date of birth" {...form.field("driver_birth_date")} />
                </div>
              </>
            ),
        },
        {
          title: "Review and send",
          description: "The owner has 24 hours to answer before the request expires.",
          fields: ["message"],
          render: () => (
            <>
              <FeeSummary {...quote} />
              <Field
                as="textarea"
                rows={3}
                label="Note to the owner (optional)"
                {...form.field("message")}
              />
            </>
          ),
        },
      ];

  return (
    <div className="flex flex-col gap-6">
      <PageTitle eyebrow={isProperty ? "Apply" : "Book"} title={`Request ${item.title}`}>
        Nothing is charged until you and the owner have both signed the agreement.
      </PageTitle>

      {user.kyc_status !== "verified" && (
        <Alert tone="info">
          Verify your identity before you apply.{" "}
          <Link to="/account/identity" className="font-bold underline">
            Verify now
          </Link>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <Wizard steps={steps} form={form} submitLabel="Send request" onSubmit={submit} />
        <aside aria-label="Summary">
          <Card className="flex flex-col gap-5 lg:sticky lg:top-24">
            <ListingStrip
              listing={{
                town: item.town,
                title: item.title,
                cover_url: item.photos.find((photo) => photo.is_cover)?.url,
              }}
            />
            <FeeSummary {...quote} />
            <p className="flex items-start gap-2 text-sm text-muted">
              <CarFront size={18} className="mt-0.5 flex-none text-ok-ink" aria-hidden="true" />
              The deposit is refundable under your agreement.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
