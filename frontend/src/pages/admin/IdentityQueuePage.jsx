import { Maximize2, ScanFace } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import Lightbox from "../../components/Lightbox";
import ReviewDecision from "../../components/ReviewDecision";
import { Alert, Avatar, Card, EmptyState, Loading, PageTitle } from "../../components/ui";
import useQueueKeys from "../../hooks/useQueueKeys";
import useResource from "../../hooks/useResource";
import { formatPhone } from "../../utils/format";
import { ROLE_LABELS } from "../../utils/labels";
import QueueList from "./QueueList";

const IMAGES = [
  ["id_front_url", "Front"],
  ["id_back_url", "Back"],
  ["selfie_url", "Selfie"],
];

const REASONS = [
  "The selfie does not match the ID photo.",
  "The ID is blurry or cut off.",
  "The name does not match the account.",
];

function CheckDetail({ check, onDecided }) {
  const [open, setOpen] = useState(null);
  const decide = (action, body) =>
    api(`/api/admin/identity-checks/${check.id}/${action}`, { method: "POST", body }).then(
      onDecided,
    );
  const images = IMAGES.map(([field, label]) => ({
    url: check[field],
    alt: `${label} of ${check.user.full_name}'s document`,
    label,
  }));

  return (
    <Card className="flex animate-fade-up flex-col gap-6">
      <div className="flex items-center gap-4">
        <Avatar name={check.user.full_name} size="h-14 w-14 text-lg" />
        <div>
          <h2 className="text-2xl font-extrabold text-heading">{check.user.full_name}</h2>
          <p className="text-muted">
            {ROLE_LABELS[check.user.role]} · {check.user.email} · {formatPhone(check.user.phone)}
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {images.map((image, index) => (
          <figure key={image.label} className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setOpen(index)}
              className="group relative overflow-hidden rounded-2xl bg-subtle"
              aria-label={`Enlarge ${image.label.toLowerCase()}`}
            >
              <img src={image.url} alt={image.alt} className="aspect-[4/3] w-full object-cover" />
              <span className="absolute top-2 right-2 rounded-lg bg-night/70 p-1.5 text-white opacity-0 transition group-hover:opacity-100">
                <Maximize2 size={16} aria-hidden="true" />
              </span>
            </button>
            <figcaption className="text-sm font-bold text-muted">{image.label}</figcaption>
          </figure>
        ))}
      </div>
      <ReviewDecision
        approveLabel="Approve identity"
        reasons={REASONS}
        onApprove={() => decide("approve")}
        onReject={(reason) => decide("reject", { reason })}
      />
      {open !== null && (
        <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </Card>
  );
}

export default function IdentityQueuePage() {
  const queue = useResource("/api/admin/identity-checks");
  const [selectedId, setSelectedId] = useState(null);
  const items = queue.data || [];
  const check = items.find((item) => item.id === selectedId) || items[0];
  useQueueKeys(items, check?.id, setSelectedId);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Identity checks">
        Compare the selfie with the ID photo and the name on the account.
      </PageTitle>
      {queue.error && <Alert tone="error">{queue.error.message}</Alert>}
      {queue.loading && !queue.data && <Loading />}
      {queue.data && items.length === 0 && (
        <EmptyState icon={ScanFace} title="No identity checks waiting" />
      )}
      {check && (
        <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <QueueList
            label="Identity queue"
            items={items}
            selectedId={check.id}
            onSelect={setSelectedId}
            title={(item) => item.user.full_name}
            subtitle={(item) => ROLE_LABELS[item.user.role]}
          />
          <CheckDetail key={check.id} check={check} onDecided={queue.reload} />
        </div>
      )}
    </div>
  );
}
