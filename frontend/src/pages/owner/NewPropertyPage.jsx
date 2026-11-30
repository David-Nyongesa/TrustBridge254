import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import PlaceFields from "../../components/listings/PlaceFields";
import PropertyBasics, {
  EMPTY_PROPERTY,
  propertyBody,
} from "../../components/listings/PropertyFields";
import UnitFields, { EMPTY_UNIT, unitBody, unitTotals } from "../../components/listings/UnitFields";
import { Button, PageTitle } from "../../components/ui";
import Wizard from "../../components/Wizard";
import useForm from "../../hooks/useForm";
import { toast } from "../../lib/toast";
import { formatKES } from "../../utils/format";
import { UNIT_TYPES } from "../../utils/labels";

function Review({ values, units }) {
  const rows = [
    ["Title", values.title || "—"],
    ["Use", values.property_use === "commercial" ? "Commercial" : "Residential"],
    ["Place", [values.neighbourhood, values.town].filter(Boolean).join(", ") || "—"],
    ["Map pin", values.latitude === "" ? "Not set" : `${values.latitude}, ${values.longitude}`],
  ];
  return (
    <div className="flex flex-col gap-5">
      <dl className="grid gap-3 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-subtle px-4 py-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-bold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line">
        {units.map((unit, index) => (
          <li key={index} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="font-bold">
              {unit.code.toUpperCase() || `Unit ${index + 1}`}{" "}
              <span className="font-normal text-muted">{UNIT_TYPES[unit.unit_type]}</span>
            </span>
            <span className="text-sm">
              {formatKES(unitTotals(unit).monthly)} a month · {formatKES(unitTotals(unit).moveIn)}{" "}
              to move in
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        It is saved as a draft. Add photos next, then send it for review.
      </p>
    </div>
  );
}

export default function NewPropertyPage() {
  const navigate = useNavigate();
  const form = useForm(EMPTY_PROPERTY);
  const [units, setUnits] = useState([{ ...EMPTY_UNIT }]);

  function changeUnit(index, name, value) {
    setUnits((rows) => rows.map((row, i) => (i === index ? { ...row, [name]: value } : row)));
  }

  async function save() {
    const created = await form.submit((values) =>
      api("/api/properties", {
        method: "POST",
        body: { ...propertyBody(values), units: units.map(unitBody) },
      }),
    );
    if (created) {
      toast.success("Draft saved. Now add photos.");
      navigate(`/account/properties/${created.id}`);
    }
  }

  const steps = [
    {
      title: "Basics",
      description: "What renters see first.",
      fields: ["title", "property_use", "description"],
      render: () => <PropertyBasics form={form} />,
    },
    {
      title: "Location",
      description: "The county and town are shown on the listing; the pin puts it on the map.",
      fields: ["county_id", "town", "neighbourhood", "latitude", "longitude"],
      render: () => <PlaceFields form={form} />,
    },
    {
      title: "Units",
      description: "Each unit gets its own M-Pesa account reference when you save.",
      fields: ["units"],
      render: () => (
        <div className="flex flex-col gap-4">
          {units.map((unit, index) => (
            <fieldset
              key={index}
              className="flex flex-col gap-3 rounded-2xl border border-line p-4"
            >
              <legend className="px-1 text-sm font-bold text-muted">Unit {index + 1}</legend>
              <UnitFields
                values={unit}
                errors={form.errors.units?.[index]}
                onChange={(name, value) => changeUnit(index, name, value)}
              />
              {units.length > 1 && (
                <Button
                  variant="quiet"
                  icon={Trash2}
                  className="self-start text-danger"
                  onClick={() => setUnits((rows) => rows.filter((_, i) => i !== index))}
                >
                  Remove unit {index + 1}
                </Button>
              )}
            </fieldset>
          ))}
          <Button
            variant="outline"
            icon={Plus}
            className="self-start"
            onClick={() => setUnits((rows) => [...rows, { ...EMPTY_UNIT }])}
          >
            Add another unit
          </Button>
        </div>
      ),
    },
    {
      title: "Review",
      fields: [],
      render: () => <Review values={form.values} units={units} />,
    },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle eyebrow="New listing" title="Add a property" />
      <Wizard steps={steps} form={form} submitLabel="Save draft" onSubmit={save} />
    </div>
  );
}
