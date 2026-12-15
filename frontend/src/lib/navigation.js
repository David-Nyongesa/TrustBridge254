import {
  Activity,
  BadgeCheck,
  Building2,
  Car,
  ClipboardCheck,
  Heart,
  Inbox,
  KeyRound,
  MessageSquare,
  LayoutDashboard,
  ScanFace,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";

export const PUBLIC_LINKS = [
  { to: "/houses", label: "Houses", icon: Building2 },
  { to: "/vehicles", label: "Cars and motorcycles", icon: Car },
];

export const SAVED_LINK = { to: "/saved", label: "Saved listings", icon: Heart };

export const INFO_LINKS = [
  { to: "/privacy", label: "Privacy notice", icon: ShieldCheck },
  { to: "/status", label: "System status", icon: Activity },
];

const ACCOUNT_LINKS = [
  { to: "/account", label: "Overview", icon: LayoutDashboard, end: true },
  {
    to: "/admin/listings",
    label: "Review listings",
    icon: ClipboardCheck,
    permission: "can_review_listings",
  },
  {
    to: "/admin/identity",
    label: "Identity checks",
    icon: ScanFace,
    permission: "can_manage_users",
  },
  { to: "/admin/users", label: "Users", icon: Users, permission: "can_manage_users" },
  {
    to: "/account/listings",
    label: "My properties",
    icon: Building2,
    permission: "can_list_properties",
  },
  {
    to: "/account/listings",
    label: "Managed properties",
    icon: Building2,
    permission: "can_manage_for_landlords",
  },
  { to: "/account/listings", label: "My vehicles", icon: Car, permission: "can_list_vehicles" },
  { to: "/owner/requests", label: "Requests", icon: Inbox, permission: "can_list_properties" },
  { to: "/owner/requests", label: "Requests", icon: Inbox, permission: "can_list_vehicles" },
  { to: "/owner/requests", label: "Requests", icon: Inbox, permission: "can_manage_for_landlords" },
  { to: "/account/rentals", label: "My rentals", icon: KeyRound, permission: "can_rent" },
  { to: "/account/messages", label: "Messages", icon: MessageSquare, permission: "can_rent" },
  {
    to: "/account/messages",
    label: "Messages",
    icon: MessageSquare,
    permission: "can_manage_for_landlords",
  },
  {
    to: "/account/identity",
    label: "Verify identity",
    icon: BadgeCheck,
    permission: "can_submit_identity",
  },
  { to: "/account/profile", label: "Profile", icon: UserRound },
];

export const BROWSE_LINK = { to: "/houses", label: "Browse rentals", icon: Heart };

export function accountLinks(user) {
  if (!user) return [];
  return ACCOUNT_LINKS.filter(
    (link) => !link.permission || user.permissions.includes(link.permission),
  );
}
