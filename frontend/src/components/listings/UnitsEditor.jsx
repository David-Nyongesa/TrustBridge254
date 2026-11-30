import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { api, fieldErrors } from "../../api/client";
import { toast } from "../../lib/toast";
import { formatKES } from "../../utils/format";
import { UNIT_STATUS, UNIT_TYPES } from "../../utils/labels";
import { Alert, Badge, Button, Card, CloseButton, Modal } from "../ui";
import UnitFields, { EMPTY_UNIT, unitBody, unitValues } from "./UnitFields";

function UnitDialog({ listingId, unit, onSaved, onClose }) {
  const [values, setValues] = useState(unit ? unitValues(unit) : { ...EMPTY_UNIT });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const path = `/api/properties/${listingId}/units${unit ? `/${unit.id}` : ""}`;
      onSaved(await api(path, { method: unit ? "PATCH" : "POST", body: unitBody(values) }));
    } catch (failure) {
      setErrors(fieldErrors(failure));
      setError(failure.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      label={unit ? `Edit unit ${unit.code}` : "Add a unit"}
      className="max-w-3xl"
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-heading">
            {unit ? `Edit unit ${unit.code}` : "Add a unit"}
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <UnitFields
          values={values}
          errors={errors}
          onChange={(name, value) => setValues((v) => ({ ...v, [name]: value }))}
        />
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            {unit ? "Save unit" : "Add unit"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function UnitsEditor({ listingId, units, onChange, disabled }) {
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");

  async function remove(unit) {
    setError("");
    try {
      await api(`/api/properties/${listingId}/units/${unit.id}`, { method: "DELETE" });
      onChange(units.filter((u) => u.id !== unit.id));
      toast.success(`Unit ${unit.code} deleted.`);
    } catch (failure) {
      setError(failure.message);
    }
  }

  async function toggleAvailable(unit) {
    setError("");
    const status = unit.status === "vacant" ? "unavailable" : "vacant";
    try {
      const saved = await api(`/api/properties/${listingId}/units/${unit.id}`, {
        method: "PATCH",
        body: { status },
      });
      onChange(units.map((u) => (u.id === saved.id ? saved : u)));
    } catch (failure) {
      setError(failure.message);
    }
  }

  function saved(unit) {
    const exists = units.some((u) => u.id === unit.id);
    onChange(exists ? units.map((u) => (u.id === unit.id ? unit : u)) : [...units, unit]);
    toast.success(`Unit ${unit.code} saved.`);
    setDialog(null);
  }

  return (
    <Card aria-labelledby="units-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="units-title" className="text-lg font-bold text-heading">
          Units
        </h2>
        {!disabled && (
          <Button size="sm" icon={Plus} onClick={() => setDialog({ unit: null })}>
            Add a unit
          </Button>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {units.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[15px]">
            <thead className="border-b border-line text-sm text-muted">
              <tr>
                <th className="py-2 pr-3 font-bold">Unit</th>
                <th className="py-2 pr-3 font-bold">Rent</th>
                <th className="py-2 pr-3 font-bold">Deposit</th>
                <th className="py-2 pr-3 font-bold">Service</th>
                <th className="py-2 pr-3 font-bold">M-Pesa account</th>
                <th className="py-2 pr-3 font-bold">Status</th>
                <th className="py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {units.map((unit) => (
                <tr key={unit.id} className="border-b border-line last:border-0">
                  <td className="py-3 pr-3">
                    <p className="font-bold">{unit.code}</p>
                    <p className="text-sm text-muted">{UNIT_TYPES[unit.unit_type]}</p>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">{formatKES(unit.monthly_rent)}</td>
                  <td className="py-3 pr-3 whitespace-nowrap">{formatKES(unit.deposit)}</td>
                  <td className="py-3 pr-3 whitespace-nowrap">{formatKES(unit.service_charge)}</td>
                  <td className="py-3 pr-3">
                    <code className="rounded-lg bg-subtle px-2 py-1 text-sm font-bold">
                      {unit.paybill_ref}
                    </code>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone={UNIT_STATUS[unit.status].tone}>
                      {UNIT_STATUS[unit.status].label}
                    </Badge>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {!disabled && (
                      <div className="flex justify-end gap-1">
                        {["vacant", "unavailable"].includes(unit.status) && (
                          <Button variant="ghost" size="sm" onClick={() => toggleAvailable(unit)}>
                            {unit.status === "vacant" ? "Mark unavailable" : "Mark vacant"}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Pencil}
                          aria-label={`Edit unit ${unit.code}`}
                          onClick={() => setDialog({ unit })}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          className="text-danger"
                          aria-label={`Delete unit ${unit.code}`}
                          onClick={() => remove(unit)}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog && (
        <UnitDialog
          listingId={listingId}
          unit={dialog.unit}
          onSaved={saved}
          onClose={() => setDialog(null)}
        />
      )}
    </Card>
  );
}
