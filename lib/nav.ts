export const PRIMARY_NAV = [
  { href: "/", label: "Feed" },
  { href: "/map", label: "Safety map" },
  { href: "/alerts", label: "Alerts & tips" },
  { href: "/track", label: "Track a report" },
  { href: "/about", label: "About" },
] as const;

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/posts");
  return pathname === href || pathname.startsWith(`${href}/`);
}
