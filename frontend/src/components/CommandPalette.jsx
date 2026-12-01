import {
  Building2,
  Car,
  CornerDownLeft,
  LogIn,
  LogOut,
  Moon,
  Search,
  Sun,
  UserPlus,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

import { api } from "../api/client";
import useDebounced from "../hooks/useDebounced";
import { accountLinks, INFO_LINKS, PUBLIC_LINKS, SAVED_LINK } from "../lib/navigation";
import { applyTheme, currentTheme } from "../lib/theme";
import { formatKES } from "../utils/format";
import { selectUser, signOut } from "../store/authSlice";
import { Modal } from "./ui";

const OPEN_EVENT = "tb254:command-palette";

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function useCommands() {
  const user = useSelector(selectUser);
  const navigate = useNavigate();
  const dispatch = useDispatch();

  return useMemo(() => {
    const go = (to) => () => navigate(to);
    const pages = [...PUBLIC_LINKS, SAVED_LINK, ...accountLinks(user), ...INFO_LINKS].map(
      (link) => ({
        id: `go:${link.to}:${link.label}`,
        group: "Go to",
        label: link.label,
        icon: link.icon,
        run: go(link.to),
      }),
    );
    const dark = currentTheme() === "dark";
    const actions = [
      {
        id: "theme",
        group: "Actions",
        label: dark ? "Switch to light mode" : "Switch to dark mode",
        icon: dark ? Sun : Moon,
        run: () => applyTheme(dark ? "light" : "dark"),
      },
      ...(user
        ? [
            {
              id: "sign-out",
              group: "Actions",
              label: "Sign out",
              icon: LogOut,
              run: async () => {
                await dispatch(signOut());
                navigate("/sign-in");
              },
            },
          ]
        : [
            { id: "sign-in", group: "Actions", label: "Sign in", icon: LogIn, run: go("/sign-in") },
            {
              id: "register",
              group: "Actions",
              label: "Create an account",
              icon: UserPlus,
              run: go("/register"),
            },
          ]),
    ];
    return [...pages, ...actions];
  }, [user, navigate, dispatch]);
}

async function findListings(term) {
  const search = (category) =>
    api(`/api/listings?${new URLSearchParams({ category, q: term })}`)
      .then((page) => page.items.slice(0, 4))
      .catch(() => []);
  const [homes, vehicles] = await Promise.all([search("property"), search("vehicle")]);
  return [...homes, ...vehicles];
}

function useListingCommands(query) {
  const navigate = useNavigate();
  const term = useDebounced(query.trim(), 250);
  const [found, setFound] = useState({ term: "", items: [] });

  useEffect(() => {
    if (term.length < 2) return undefined;
    let current = true;
    findListings(term).then((items) => {
      if (current) setFound({ term, items });
    });
    return () => {
      current = false;
    };
  }, [term]);

  const searching = query.trim().length >= 2 && found.term !== query.trim();
  const commands =
    query.trim().length >= 2 && found.term === term
      ? found.items.map((listing) => ({
          id: `listing:${listing.id}`,
          group: "Listings",
          label: listing.title,
          hint: `${formatKES(listing.price, { cents: false })} / ${listing.price_period}`,
          icon: listing.category === "property" ? Building2 : Car,
          run: () => navigate(`/listings/${listing.id}`),
        }))
      : [];
  return { commands, searching };
}

function Palette({ onClose }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const commands = useCommands();
  const listings = useListingCommands(query);
  const results = [
    ...commands.filter((command) =>
      command.label.toLowerCase().includes(query.trim().toLowerCase()),
    ),
    ...listings.commands,
  ];

  function run(command) {
    onClose();
    command.run();
  }

  function onKeyDown(event) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      run(results[active]);
    }
  }

  let lastGroup = null;
  return (
    <div onKeyDown={onKeyDown}>
      <div className="flex items-center gap-3 border-b border-line px-5">
        <Search size={20} className="text-muted" aria-hidden="true" />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          placeholder="Search pages, actions and listings…"
          aria-label="Search pages, actions and listings"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={results[active] ? `cmd-${active}` : undefined}
          className="h-16 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-muted"
        />
      </div>
      <ul id="command-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
        {results.length === 0 && !listings.searching && (
          <li className="px-4 py-8 text-center text-muted">No matches</li>
        )}
        {results.map((command, index) => {
          const header = command.group !== lastGroup ? command.group : null;
          lastGroup = command.group;
          const Icon = command.icon;
          return (
            <li key={command.id} role="presentation">
              {header && (
                <p className="px-3 pt-3 pb-1 text-xs font-bold tracking-wide text-muted uppercase">
                  {header}
                </p>
              )}
              <div
                id={`cmd-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => run(command)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 ${
                  index === active ? "bg-subtle text-heading" : "text-ink"
                }`}
              >
                <Icon size={18} aria-hidden="true" className="text-muted" />
                <span className="flex-1 truncate font-semibold">{command.label}</span>
                {command.hint && <span className="text-sm text-muted">{command.hint}</span>}
                {index === active && (
                  <CornerDownLeft size={16} aria-hidden="true" className="text-muted" />
                )}
              </div>
            </li>
          );
        })}
        {listings.searching && (
          <li role="presentation" className="px-4 py-3 text-sm text-muted">
            Searching listings…
          </li>
        )}
      </ul>
    </div>
  );
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <Modal open={open} onClose={close} label="Command palette" className="max-w-xl overflow-hidden">
      <Palette onClose={close} />
    </Modal>
  );
}
