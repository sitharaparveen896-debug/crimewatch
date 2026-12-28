import { CategoryIcon } from "@/components/feed/CategoryIcon";

/** Category label: coloured icon + dark text on a light tint of the same colour (contrast-safe; colour is never the only signal). */
export function CategoryChip({ name, colour, icon }: { name: string; colour: string; icon: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-xs font-semibold text-ink" style={{ backgroundColor: `color-mix(in srgb, ${colour} 16%, white)` }}>
      <span className="grid size-5 place-items-center rounded-full text-white" style={{ backgroundColor: colour }}>
        <CategoryIcon icon={icon} className="size-3" />
      </span>
      {name}
    </span>
  );
}
