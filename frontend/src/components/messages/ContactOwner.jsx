import { MessageSquare } from "lucide-react";
import { useState } from "react";
import { useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import { toast } from "../../lib/toast";
import { selectUser } from "../../store/authSlice";
import { Alert, Button, CloseButton, Field, Modal } from "../ui";

/** A first message to the owner of a listing. Signed-out visitors are asked to sign in first. */
export default function ContactOwner({ listing }) {
  const user = useSelector(selectUser);
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function start() {
    if (!user) {
      navigate(`/sign-in?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setOpen(true);
  }

  async function send(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const conversation = await api("/api/conversations", {
        method: "POST",
        body: { listing_id: listing.id, body },
      });
      toast.success("Message sent.");
      navigate(`/account/messages/${conversation.id}`);
    } catch (failure) {
      setError(failure.details?.body || failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" icon={MessageSquare} onClick={start}>
        Message the owner
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        label="Message the owner"
        className="max-w-lg"
      >
        <form onSubmit={send} noValidate className="flex flex-col gap-5 p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-xl font-extrabold text-heading">Message the owner</h2>
            <CloseButton onClick={() => setOpen(false)} />
          </div>
          <p className="text-muted">
            About <b className="text-heading">{listing.title}</b>. Phone numbers and email addresses
            stay hidden until you have an agreement.
          </p>
          {error && <Alert tone="error">{error}</Alert>}
          <Field
            as="textarea"
            rows={4}
            label="Your message"
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="royal" busy={busy} disabled={!body.trim()}>
              Send message
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
