import { LISTING_STATUS } from "../../utils/labels";
import { Badge } from "../ui";

const DOT = {
  muted: "bg-muted",
  gold: "bg-gold",
  ok: "bg-ok-ink",
  royal: "bg-link",
  danger: "bg-danger",
};

export default function StatusBadge({ status }) {
  const { label, tone } = LISTING_STATUS[status];
  return (
    <Badge tone={tone}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />
      {label}
    </Badge>
  );
}
