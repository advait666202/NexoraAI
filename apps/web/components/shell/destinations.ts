/**
 * design.md 6.1: the six product areas, in workflow order. A destination is a link only
 * once its route exists in this build; until then it is listed but not offered.
 */
export interface Destination {
  label: string;
  href: string;
  available: boolean;
}

export const DESTINATIONS: Destination[] = [
  { label: "Setup", href: "/setup", available: true },
  { label: "Dashboard", href: "/dashboard", available: false },
  { label: "Analysis", href: "/analysis", available: false },
  { label: "Evidence", href: "/evidence", available: false },
  { label: "Review", href: "/review", available: false },
  { label: "Report", href: "/report", available: false },
];
