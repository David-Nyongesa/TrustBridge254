import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Modal } from "../components/ui";

function Harness() {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");
  return (
    <Modal open={open} onClose={() => setOpen(false)} label="Write a note">
      <label htmlFor="note">Note</label>
      <textarea id="note" value={text} onChange={(event) => setText(event.target.value)} />
      <button type="button">Save</button>
    </Modal>
  );
}

describe("Modal", () => {
  it("keeps focus in the field while the parent re-renders on every keystroke", async () => {
    render(<Harness />);

    const note = screen.getByLabelText("Note");
    await userEvent.type(note, "Is it still free?");

    expect(screen.getByRole("dialog", { name: "Write a note" })).toBeInTheDocument();
    expect(note).toHaveValue("Is it still free?");
    expect(note).toHaveFocus();
  });

  it("still closes on Escape", async () => {
    render(<Harness />);

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
