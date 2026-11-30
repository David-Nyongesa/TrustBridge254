import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import Stepper from "./Stepper";
import { Alert, Button, Card } from "./ui";

/**
 * A multi-step form. Each step lists the field names it owns ("vehicle.make" for nested ones),
 * so an error from the API opens the step that holds the field.
 */
export default function Wizard({ steps, form, submitLabel, onSubmit }) {
  const [current, setCurrent] = useState(0);
  const last = current === steps.length - 1;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  useEffect(() => {
    const fields = Object.entries(form.errors).flatMap(([key, value]) =>
      value && typeof value === "object"
        ? Object.keys(value).map((inner) => `${key}.${inner}`)
        : [key],
    );
    if (fields.length === 0) return;
    const index = stepsRef.current.findIndex((step) =>
      step.fields.some((field) => fields.includes(field)),
    );
    if (index >= 0) setCurrent(index);
  }, [form.errors]);

  function handleSubmit(event) {
    event.preventDefault();
    if (last) onSubmit();
    else setCurrent((index) => index + 1);
  }

  const step = steps[current];
  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <Stepper steps={steps} current={current} onStep={setCurrent} />
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      <Card key={step.title} className="flex animate-fade-up flex-col gap-5">
        <div>
          <p className="text-sm font-bold text-accent">
            Step {current + 1} of {steps.length}
          </p>
          <h2 className="text-xl font-extrabold text-heading">{step.title}</h2>
          {step.description && <p className="mt-1 text-muted">{step.description}</p>}
        </div>
        {step.render()}
      </Card>
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          icon={ArrowLeft}
          disabled={current === 0}
          onClick={() => setCurrent((index) => index - 1)}
        >
          Back
        </Button>
        {last ? (
          <Button type="submit" variant="gold" size="lg" busy={form.busy}>
            {submitLabel}
          </Button>
        ) : (
          <Button type="submit" variant="royal">
            Next <ArrowRight size={18} aria-hidden="true" />
          </Button>
        )}
      </div>
    </form>
  );
}
