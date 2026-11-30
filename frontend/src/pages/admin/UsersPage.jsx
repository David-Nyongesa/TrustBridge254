import { Search, UserCheck, UserX, Users } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import Pagination from "../../components/Pagination";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  CloseButton,
  EmptyState,
  Field,
  Loading,
  Modal,
  PageTitle,
} from "../../components/ui";
import useDebounced from "../../hooks/useDebounced";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { formatPhone } from "../../utils/format";
import { KYC_LABELS, ROLE_LABELS } from "../../utils/labels";

const STATUSES = [
  ["", "Anyone"],
  ["active", "Active"],
  ["suspended", "Suspended"],
];

function SuspendDialog({ user, onDone, onClose }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const action = user.is_active ? "suspend" : "reinstate";

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const updated = await api(`/api/admin/users/${user.id}/${action}`, {
        method: "POST",
        body: { reason },
      });
      toast.success(`${user.full_name} is ${updated.is_active ? "active again" : "suspended"}.`);
      onDone(updated);
    } catch (failure) {
      setError(failure.details?.reason || failure.message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} label={`${action} ${user.full_name}`} className="max-w-lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-heading">
              {user.is_active ? "Suspend" : "Reinstate"} {user.full_name}?
            </h2>
            <p className="mt-1 text-sm text-muted">
              {user.is_active
                ? "They are signed out everywhere and cannot sign in until reinstated."
                : "They can sign in again straight away."}
            </p>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <Field
          as="textarea"
          rows={3}
          label={`Reason to ${action} ${user.full_name}`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={user.is_active ? "danger" : "royal"} busy={busy}>
            {user.is_active ? "Suspend user" : "Reinstate user"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const [filters, setFilters] = useState({ role: "", status: "", page: 1 });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const q = useDebounced(search.trim());
  const query = new URLSearchParams(
    Object.entries({ q, ...filters }).filter(([, value]) => value !== ""),
  ).toString();
  const users = useResource(`/api/admin/users?${query}`);

  function change(name, value) {
    setFilters((current) => ({ ...current, [name]: value, page: name === "page" ? value : 1 }));
  }

  function replaceUser(updated) {
    users.setData({
      ...users.data,
      items: users.data.items.map((item) => (item.id === updated.id ? updated : item)),
    });
    setEditing(null);
  }

  const chip = (active) =>
    `min-h-10 rounded-full px-4 text-sm font-bold transition ${
      active ? "bg-primary text-white" : "bg-surface text-ink ring-1 ring-line hover:bg-subtle"
    }`;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Users">
        Search, then suspend or reinstate an account with a reason.
      </PageTitle>
      <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
        <Field
          label="Search"
          type="search"
          icon={Search}
          placeholder="Name, email or phone"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            change("page", 1);
          }}
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Role">
          {[["", "All roles"], ...Object.entries(ROLE_LABELS)].map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={filters.role === value}
              className={chip(filters.role === value)}
              onClick={() => change("role", value)}
            >
              {label}
            </button>
          ))}
          <span className="mx-1 w-px bg-line" />
          {STATUSES.map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={filters.status === value}
              className={chip(filters.status === value)}
              onClick={() => change("status", value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {users.error && <Alert tone="error">{users.error.message}</Alert>}
      {users.loading && !users.data && <Loading rows={5} />}
      {users.data?.items.length === 0 && <EmptyState icon={Users} title="No users match" />}
      {users.data?.items.length > 0 && (
        <>
          <p className="text-sm text-muted">{users.data.total} users</p>
          <div className="overflow-x-auto rounded-3xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[760px] text-left">
              <thead className="border-b border-line text-sm text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-bold">
                    Person
                  </th>
                  <th scope="col" className="px-5 py-3 font-bold">
                    Role
                  </th>
                  <th scope="col" className="px-5 py-3 font-bold">
                    Identity
                  </th>
                  <th scope="col" className="px-5 py-3 font-bold">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.data.items.map((user) => (
                  <tr
                    key={user.id}
                    className="border-b border-line transition last:border-0 hover:bg-subtle/60"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={user.full_name} size="h-9 w-9 text-xs" />
                        <div>
                          <p className="font-bold text-ink">{user.full_name}</p>
                          <p className="text-sm text-muted">
                            {user.email} · {formatPhone(user.phone)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-sm font-semibold whitespace-nowrap">
                      {ROLE_LABELS[user.role]}
                    </td>
                    <td className="px-5 py-3 text-sm text-muted">
                      {user.role === "admin" ? "—" : KYC_LABELS[user.kyc_status]}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={user.is_active ? "ok" : "danger"}>
                        {user.is_active ? "Active" : "Suspended"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {user.role !== "admin" && (
                        <Button
                          size="sm"
                          variant={user.is_active ? "outline" : "royal"}
                          icon={user.is_active ? UserX : UserCheck}
                          onClick={() => setEditing(user)}
                        >
                          {user.is_active ? "Suspend" : "Reinstate"}{" "}
                          <span className="sr-only">{user.full_name}</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={users.data.page}
            pages={users.data.pages}
            onPage={(p) => change("page", p)}
          />
        </>
      )}
      {editing && (
        <SuspendDialog user={editing} onDone={replaceUser} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
