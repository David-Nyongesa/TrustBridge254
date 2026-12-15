import { AGREEMENT_STATUS, REQUEST_STATUS } from "../../utils/labels";
import { Badge } from "../ui";

export default function StatusPill({ kind = "request", status }) {
  const table = kind === "agreement" ? AGREEMENT_STATUS : REQUEST_STATUS;
  const { label, tone } = table[status] || { label: status, tone: "muted" };
  return <Badge tone={tone}>{label}</Badge>;
}
