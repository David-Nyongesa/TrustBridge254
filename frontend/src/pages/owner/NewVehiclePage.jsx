import { useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import PlaceFields from "../../components/listings/PlaceFields";
import {
  EMPTY_VEHICLE,
  VehicleBasics,
  vehicleBody,
  VehicleInsurance,
  VehiclePricing,
} from "../../components/listings/VehicleFields";
import { PageTitle } from "../../components/ui";
import Wizard from "../../components/Wizard";
import useForm from "../../hooks/useForm";
import { toast } from "../../lib/toast";

const v = (...names) => names.map((name) => `vehicle.${name}`);

export default function NewVehiclePage() {
  const navigate = useNavigate();
  const form = useForm(EMPTY_VEHICLE);

  async function save() {
    const created = await form.submit((values) =>
      api("/api/vehicles", { method: "POST", body: vehicleBody(values) }),
    );
    if (created) {
      toast.success("Draft saved. Now add photos.");
      navigate(`/account/vehicles/${created.id}`);
    }
  }

  const steps = [
    {
      title: "Vehicle",
      fields: [
        "category",
        "title",
        "description",
        ...v(
          "registration_no",
          "make",
          "model",
          "year",
          "transmission",
          "fuel_type",
          "seats",
          "min_driver_age",
        ),
      ],
      render: () => <VehicleBasics form={form} isNew />,
    },
    {
      title: "Prices",
      description: "Renters see every amount before they book.",
      fields: v(
        "daily_rate",
        "weekly_rate",
        "deposit",
        "self_drive",
        "with_driver",
        "driver_daily_rate",
      ),
      render: () => <VehiclePricing form={form} />,
    },
    {
      title: "Insurance",
      description: "Renters can only book vehicles with valid insurance.",
      fields: v(
        "insurance_type",
        "insurance_policy_no",
        "insurance_expires_on",
        "insurance_doc_url",
      ),
      render: () => <VehicleInsurance form={form} />,
    },
    {
      title: "Pick-up",
      description: "Where renters collect the vehicle.",
      fields: ["county_id", "town", "neighbourhood", "latitude", "longitude"],
      render: () => <PlaceFields form={form} areaLabel="Pick-up area" />,
    },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle eyebrow="New listing" title="Add a vehicle" />
      <Wizard steps={steps} form={form} submitLabel="Save draft" onSubmit={save} />
    </div>
  );
}
