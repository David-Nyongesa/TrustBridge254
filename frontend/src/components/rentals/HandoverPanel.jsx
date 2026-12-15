import { Camera, CircleCheck, Fuel, Gauge, Hourglass, KeyRound } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import useForm from "../../hooks/useForm";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { formatDateTime, formatKES } from "../../utils/format";
import { HANDOVER_LABELS } from "../../utils/labels";
import DropZone from "../DropZone";
import { Alert, Badge, Button, Card, CloseButton, Field, Loading, Modal } from "../ui";

const STAGES = { tenancy: ["move_in", "move_out"], vehicle_hire: ["pickup", "return"] };
const CLOSING = ["move_out", "return"];

function RecordDialog({ agreement, stage, open, onClose, onDone }) {
  const vehicle = agreement.kind === "vehicle_hire";
  const closing = CLOSING.includes(stage);
  const form = useForm({
    odometer_km: "",
    fuel_level_pct: "",
    notes: "",
    deductions: "",
    photo_urls: [],
  });
  const [uploading, setUploading] = useState(0);

  async function addPhotos(files) {
    setUploading((count) => count + files.length);
    for (const file of files) {
      const body = new FormData();
      body.append("photo", file);
      try {
        const { url } = await api("/api/uploads/handover-photo", { method: "POST", body });
        form.setValues((current) => ({ ...current, photo_urls: [...current.photo_urls, url] }));
      } catch (error) {
        toast.error(error.message);
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }

  function submit(event) {
    event.preventDefault();
    return form.submit(async (values) => {
      const body = {
        stage,
        notes: values.notes || null,
        photo_urls: values.photo_urls,
        deductions: values.deductions || "0",
      };
      if (vehicle) {
        body.odometer_km = values.odometer_km === "" ? null : Number(values.odometer_km);
        body.fuel_level_pct = values.fuel_level_pct === "" ? null : Number(values.fuel_level_pct);
      }
      onDone(await api(`/api/agreements/${agreement.id}/handovers`, { method: "POST", body }));
      toast.success("Recorded. The renter has been asked to confirm.");
      onClose();
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      label={`Record ${HANDOVER_LABELS[stage]}`}
      className="max-w-lg"
    >
      <form
        onSubmit={submit}
        noValidate
        className="flex max-h-[80vh] flex-col gap-5 overflow-y-auto p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-extrabold text-heading">{HANDOVER_LABELS[stage]}</h2>
          <CloseButton onClick={onClose} />
        </div>
        {form.formError && <Alert tone="error">{form.formError}</Alert>}
        {vehicle && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              type="number"
              min="0"
              label="Odometer (km)"
              icon={Gauge}
              {...form.field("odometer_km")}
            />
            <Field
              type="number"
              min="0"
              max="100"
              label="Fuel level (%)"
              icon={Fuel}
              {...form.field("fuel_level_pct")}
            />
          </div>
        )}
        <DropZone
          label="Photos"
          hint="JPEG, PNG or WebP, up to 5 MB each"
          multiple
          name="handover-photos"
          onFiles={addPhotos}
        />
        {(form.values.photo_urls.length > 0 || uploading > 0) && (
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <Camera size={16} aria-hidden="true" />
            {form.values.photo_urls.length} photo{form.values.photo_urls.length === 1 ? "" : "s"}{" "}
            added
            {uploading > 0 && ` · ${uploading} uploading…`}
          </p>
        )}
        {form.errors.photo_urls && (
          <p className="text-sm font-semibold text-danger">{form.errors.photo_urls}</p>
        )}
        {closing && (
          <Field
            type="number"
            min="0"
            label="Deposit deductions (KES)"
            hint={`Of a ${formatKES(agreement.deposit)} deposit. List what they are for in the notes.`}
            {...form.field("deductions")}
          />
        )}
        <Field as="textarea" rows={3} label="Notes" {...form.field("notes")} />
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="gold" busy={form.busy} disabled={uploading > 0}>
            Save record
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ agreement, stage, record, canRecord, onRecord, onConfirm, confirming }) {
  const renter = agreement.my_side === "renter";
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-extrabold text-heading">{HANDOVER_LABELS[stage]}</h3>
        {!record && <Badge tone="muted">Not recorded</Badge>}
        {record && !record.renter_confirmed_at && (
          <Badge tone="gold" icon={Hourglass}>
            Waiting for the renter
          </Badge>
        )}
        {record?.renter_confirmed_at && (
          <Badge tone="ok" icon={CircleCheck}>
            Confirmed {formatDateTime(record.renter_confirmed_at)}
          </Badge>
        )}
      </div>
      {record && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[15px] text-ink">
          {record.odometer_km != null && (
            <div>Odometer {record.odometer_km.toLocaleString("en-KE")} km</div>
          )}
          {record.fuel_level_pct != null && <div>Fuel {record.fuel_level_pct}%</div>}
          {Number(record.deductions) > 0 && <div>Deductions {formatKES(record.deductions)}</div>}
          {record.photo_urls.length > 0 && <div>{record.photo_urls.length} photos</div>}
          {record.notes && <p className="w-full whitespace-pre-line text-muted">{record.notes}</p>}
        </dl>
      )}
      {record && record.photo_urls.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {record.photo_urls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              className="h-16 w-20 flex-none rounded-xl object-cover"
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {!record && canRecord && (
          <Button variant="royal" size="sm" icon={KeyRound} onClick={() => onRecord(stage)}>
            Record {HANDOVER_LABELS[stage].toLowerCase()}
          </Button>
        )}
        {record && !record.renter_confirmed_at && renter && (
          <Button
            variant="gold"
            size="sm"
            icon={CircleCheck}
            busy={confirming === stage}
            onClick={() => onConfirm(stage)}
          >
            Confirm it is correct
          </Button>
        )}
      </div>
    </li>
  );
}

export default function HandoverPanel({ agreement, onChanged }) {
  const records = useResource(`/api/agreements/${agreement.id}/handovers`);
  const [recording, setRecording] = useState(null);
  const [confirming, setConfirming] = useState(null);

  async function confirm(stage) {
    setConfirming(stage);
    try {
      await api(`/api/agreements/${agreement.id}/handovers/${stage}/confirm`, { method: "POST" });
      toast.success("Confirmed.");
      records.reload();
      onChanged();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setConfirming(null);
    }
  }

  const stages = STAGES[agreement.kind];
  const list = records.data || [];
  const running = ["active", "notice_given"].includes(agreement.status);
  const manager = ["owner", "manager"].includes(agreement.my_side);
  const found = (stage) => list.find((record) => record.stage === stage);
  const canRecord = (stage) =>
    manager && running && (stage === stages[0] || Boolean(found(stages[0])));

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold text-heading">
        {agreement.kind === "tenancy" ? "Move-in and move-out" : "Pick-up and return"}
      </h2>
      {records.error && <Alert tone="error">{records.error.message}</Alert>}
      {records.loading && !records.data && <Loading label="Loading records…" rows={2} />}
      {records.data && (
        <ul className="flex flex-col gap-3">
          {stages.map((stage) => (
            <Row
              key={stage}
              agreement={agreement}
              stage={stage}
              record={found(stage)}
              canRecord={canRecord(stage)}
              onRecord={setRecording}
              onConfirm={confirm}
              confirming={confirming}
            />
          ))}
        </ul>
      )}
      {!running && list.length === 0 && agreement.status !== "ended" && (
        <p className="text-sm text-muted">
          Records can be made once the agreement is active and the first payment is in.
        </p>
      )}
      {recording && (
        <RecordDialog
          agreement={agreement}
          stage={recording}
          open
          onClose={() => setRecording(null)}
          onDone={() => records.reload()}
        />
      )}
    </Card>
  );
}
