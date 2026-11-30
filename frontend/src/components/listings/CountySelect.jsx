import { Map } from "lucide-react";

import useResource from "../../hooks/useResource";
import { Field } from "../ui";

export default function CountySelect({ label = "County", ...props }) {
  const counties = useResource("/api/counties");
  return (
    <Field as="select" label={label} icon={Map} {...props}>
      <option value="">Choose a county</option>
      {(counties.data || []).map((county) => (
        <option key={county.id} value={county.id}>
          {county.name}
        </option>
      ))}
    </Field>
  );
}
