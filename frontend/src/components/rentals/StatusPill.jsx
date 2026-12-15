import { AGREEMENT_STATUS, REQUEST_STATUS } from "../../utils/labels";
import { Badge } from "../ui";

export default function StatusPill({ kind = "request", status, perspective = "renter" }) {
  const table = kind === "agreement" ? AGREEMENT_STATUS : REQUEST_STATUS;
  const known = table[status] || { label: status, tone: "muted" };
  const label =
    kind === "request" && status === "pending" && perspective === "owner"
      ? "Waiting for you"
      : known.label;
  const { tone } = known;
  return <Badge tone={tone}>{label}</Badge>;
}
