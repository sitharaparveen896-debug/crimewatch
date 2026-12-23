import { CategoryIcon } from "@/components/feed/CategoryIcon";

/** Category label: coloured icon + dark text on a light chip (contrast-safe; colour is never the only signal). */
export function CategoryChip({ name, colour, icon }: { name: string; colour: string; icon: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-tint py-0.5 pr-2.5 pl-0.5 text-[11px] font-medium text-ink">
      <span className="grid size-5 place-items-center rounded-full text-white" style={{ backgroundColor: colour }}>
        <CategoryIcon icon={icon} className="size-3" />
      </span>
      {name}
    </span>
  );
}
