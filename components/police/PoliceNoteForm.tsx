"use client";

import { useState, type FormEvent } from "react";
import { POLICE_STATUSES, POLICE_STATUS_LABEL, type PoliceStatus } from "@/lib/constants";
import { useAction } from "@/components/admin/useAction";

/** Internal status + note (UC-07). Never shown publicly or to the reporter. */
export function PoliceNoteForm({ id, status, note }: { id: string; status: string; note: string | null }) {
  const [s, setS] = useState(status);
  const [n, setN] = useState(note ?? "");
  const { run, busy, errors } = useAction();

  async function submit(e: FormEvent) {
    e.preventDefault();
    await run(`/api/police/referrals/${id}`, "PATCH", { policeStatus: s, policeNote: n });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <fieldset>
        <legend className="label">Internal status</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {POLICE_STATUSES.map((p) => (
            <label key={p} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold ring-1 ${s === p ? "bg-brand/10 text-brand ring-brand/50" : "bg-tint text-muted ring-edge"}`}>
              <input type="radio" name="policeStatus" value={p} checked={s === p} onChange={() => setS(p)} className="accent-brand" />
              {POLICE_STATUS_LABEL[p as PoliceStatus]}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="police-note" className="label">
          Internal note
        </label>
        <textarea
          id="police-note"
          className="input min-h-32"
          value={n}
          onChange={(e) => setN(e.target.value)}
          maxLength={2000}
          aria-invalid={errors.fields.policeNote ? true : undefined}
          aria-describedby={errors.fields.policeNote ? "police-note-err" : "police-note-hint"}
        />
        <p id="police-note-hint" className="mt-1 text-xs text-muted">
          Visible to police viewers and admins only. Never shown to the public or the reporter.
        </p>
        {errors.fields.policeNote && (
          <p id="police-note-err" className="field-error">
            {errors.fields.policeNote}
          </p>
        )}
      </div>
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? "Saving…" : "Save status and note"}
      </button>
    </form>
  );
}
