import { AlertTriangle, Car, Megaphone, MoreHorizontal, Pill, ShieldAlert, ShoppingBag, Users, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  pill: Pill,
  users: Users,
  alert: AlertTriangle,
  shield: ShieldAlert,
  bag: ShoppingBag,
  megaphone: Megaphone,
  car: Car,
  dots: MoreHorizontal,
};

export const CATEGORY_ICON_KEYS = Object.keys(ICONS);

export function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICONS[icon] ?? MoreHorizontal;
  return <Icon aria-hidden className={className} strokeWidth={2.5} />;
}
