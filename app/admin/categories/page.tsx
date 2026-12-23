import type { Metadata } from "next";
import { db } from "@/lib/db";
import { CATEGORY_ICONS } from "@/lib/validation-admin";
import { RecordForm, type FieldSpec } from "@/components/admin/RecordForm";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { CategoryChip } from "@/components/feed/CategoryChip";

export const metadata: Metadata = { title: "Categories and tips" };

const categoryFields: FieldSpec[] = [
  { name: "name", label: "Name", type: "text", maxLength: 60 },
  { name: "slug", label: "URL slug", type: "text", maxLength: 60 },
  { name: "icon", label: "Icon", type: "select", options: CATEGORY_ICONS.map((i) => ({ value: i, label: i })) },
  { name: "colour", label: "Chip colour", type: "color" },
  { name: "severityWeight", label: "Severity weight", type: "number", step: 0.5, min: 0.5, max: 5, hint: "How much each reviewed report adds to an area's concern score." },
  { name: "isActive", label: "Active (inactive categories hide from filters; old posts stay readable)", type: "checkbox" },
  { name: "safetyTip", label: "Default safety tip", type: "textarea", maxLength: 400 },
];

export default async function AdminCategoriesPage() {
  const [categories, tips] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { reports: true } } } }),
    db.safetyTip.findMany({ orderBy: [{ sortOrder: "asc" }], include: { category: { select: { slug: true, name: true } } } }),
  ]);
  const tipFields: FieldSpec[] = [
    { name: "title", label: "Title", type: "text", maxLength: 100 },
    { name: "category", label: "Category", type: "select", options: [{ value: "", label: "General (all categories)" }, ...categories.map((c) => ({ value: c.slug, label: c.name }))] },
    { name: "sortOrder", label: "Order", type: "number", step: 1, min: 0, max: 999 },
    { name: "body", label: "Tip", type: "textarea", maxLength: 600 },
  ];
  const groups = [{ slug: "", name: "General tips" }, ...categories.map((c) => ({ slug: c.slug, name: c.name }))];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-3 py-6 sm:px-4">
      <h1 className="text-2xl font-bold text-ink">Categories and safety tips</h1>

      <section aria-labelledby="cats-h" className="space-y-3">
        <h2 id="cats-h" className="text-lg font-bold text-ink">
          Categories
        </h2>
        <ul className="space-y-3">
          {categories.map((c) => (
            <li key={c.id} className="card space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CategoryChip name={c.name} colour={c.colour} icon={c.icon} />
                <p className="text-xs text-faint">
                  weight {c.severityWeight} · {c._count.reports} reports {!c.isActive && <span className="font-semibold text-danger-ink">· inactive</span>}
                </p>
              </div>
              <p className="text-sm text-muted">{c.safetyTip}</p>
              <details>
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">Edit category</summary>
                <div className="pt-2">
                  <RecordForm
                    fields={categoryFields}
                    initial={{ name: c.name, slug: c.slug, icon: c.icon, colour: c.colour, severityWeight: c.severityWeight, isActive: c.isActive, safetyTip: c.safetyTip }}
                    endpoint={`/api/admin/categories/${c.id}`}
                    method="PATCH"
                    submitLabel="Save category"
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details className="card p-4">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand">Add a category</summary>
          <div className="pt-2">
            <RecordForm
              fields={categoryFields}
              initial={{ name: "", slug: "", icon: "dots", colour: "#475569", severityWeight: 1, isActive: true, safetyTip: "" }}
              endpoint="/api/admin/categories"
              method="POST"
              submitLabel="Add category"
              resetOnSuccess
            />
          </div>
        </details>
      </section>

      <section aria-labelledby="tips-h" className="space-y-3">
        <h2 id="tips-h" className="text-lg font-bold text-ink">
          Safety tips library (FR-30)
        </h2>
        <details className="card p-4">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand">Add a tip</summary>
          <div className="pt-2">
            <RecordForm fields={tipFields} initial={{ title: "", category: "", sortOrder: 0, body: "" }} endpoint="/api/admin/tips" method="POST" submitLabel="Add tip" resetOnSuccess />
          </div>
        </details>
        {groups.map((g) => {
          const list = tips.filter((t) => (t.category?.slug ?? "") === g.slug);
          if (!list.length) return null;
          return (
            <div key={g.slug || "general"} className="card space-y-2 p-4">
              <h3 className="font-semibold text-ink">{g.name}</h3>
              <ul className="divide-y divide-edge">
                {list.map((t) => (
                  <li key={t.id} className="space-y-1 py-3">
                    <p className="font-medium text-ink">{t.title}</p>
                    <p className="text-sm text-muted">{t.body}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <details className="w-full">
                        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">Edit tip</summary>
                        <div className="pt-2">
                          <RecordForm
                            fields={tipFields}
                            initial={{ title: t.title, category: t.category?.slug ?? "", sortOrder: t.sortOrder, body: t.body }}
                            endpoint={`/api/admin/tips/${t.id}`}
                            method="PATCH"
                            submitLabel="Save tip"
                          />
                        </div>
                      </details>
                      <ActionDialog label="Remove" buttonClass="btn btn-secondary text-danger-ink" title="Remove this tip?" confirmLabel="Remove" danger endpoint={`/api/admin/tips/${t.id}`} method="DELETE" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </div>
  );
}
