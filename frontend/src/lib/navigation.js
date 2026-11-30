import {
  Activity,
  Building2,
  Car,
  Heart,
  LayoutDashboard,
  ShieldCheck,
  UserRound,
} from "lucide-react";

export const PUBLIC_LINKS = [
  { to: "/houses", label: "Houses", icon: Building2 },
  { to: "/vehicles", label: "Cars and motorcycles", icon: Car },
];

export const INFO_LINKS = [
  { to: "/privacy", label: "Privacy notice", icon: ShieldCheck },
  { to: "/status", label: "System status", icon: Activity },
];

const ACCOUNT_LINKS = [
  { to: "/account", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/account/profile", label: "Profile", icon: UserRound },
];

export const BROWSE_LINK = { to: "/houses", label: "Browse rentals", icon: Heart };

export function accountLinks(user) {
  if (!user) return [];
  return ACCOUNT_LINKS.filter(
    (link) => !link.permission || user.permissions.includes(link.permission),
  );
}
