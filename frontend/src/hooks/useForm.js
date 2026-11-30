import { useState } from "react";

import { fieldErrors } from "../api/client";

export default function useForm(initialValues) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function setValue(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function field(name) {
    return {
      name,
      value: values[name] ?? "",
      error: errors[name],
      onChange: (event) => setValue(name, event.target.value),
    };
  }

  function checkbox(name) {
    return {
      name,
      checked: Boolean(values[name]),
      error: errors[name],
      onChange: (event) => setValue(name, event.target.checked),
    };
  }

  async function submit(action) {
    setBusy(true);
    setErrors({});
    setFormError("");
    try {
      return await action(values);
    } catch (error) {
      setErrors(fieldErrors(error));
      setFormError(error.message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return { values, setValue, setValues, errors, formError, busy, field, checkbox, submit };
}
