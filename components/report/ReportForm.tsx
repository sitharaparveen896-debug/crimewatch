"use client";

import { FormAlert } from "@/components/ui/FormAlert";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Camera, Check, Copy, ImagePlus, MapPin, ShieldAlert, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { localModerate } from "@/lib/ai/local";
import { ACCEPTED_IMAGE_EXT, ACCEPTED_IMAGE_TYPES, reportSchema } from "@/lib/validation-report";
import { shrinkImage } from "@/lib/shrink-image";
import { CameraDialog } from "@/components/report/CameraDialog";
import { FormField } from "@/components/ui/FormField";
import { Select, type SelectOption } from "@/components/ui/Select";
import { TrackingCode } from "@/components/ui/TrackingCode";
import { LocationField, type ChosenPlace } from "@/components/report/LocationField";
import { PinPicker } from "@/components/map/PinPicker";
import { formatPin, nearestArea, parsePin, PIN_HANDOFF_KEY, roundPin, type Pin } from "@/lib/pin";

interface Option {
  slug: string;
  name: string;
  colour?: string;
}

interface Props {
  categories: Option[];
  areas: (Option & Pin)[];
  user: { alias: string } | null;
}

interface SubmitResult {
  trackingCode: string;
  linkedToAccount: boolean;
  message: string;
}

const EMPTY = { description: "", category: "", area: "", observedAt: "", contact: "", anonymous: false };
const DESCRIPTION_MAX = 3000;
/** After shrinking. Vercel refuses requests over about 4.5 MB. */
const MAX_SEND_BYTES = 4 * 1024 * 1024;

/** Working title for the moderator, from the first sentence. They edit it before publishing. */
function titleFrom(description: string): string {
  const text = description.trim().replace(/\s+/g, " ");
  const sentence = /^.{8,}?(?=[.!?](?:\s|$))/.exec(text)?.[0] ?? text;
  return sentence.length <= 80 ? sentence : `${sentence.slice(0, 78).replace(/\s+\S*$/, "")}…`;
}

function omit(o: Record<string, string>, key: string): Record<string, string> {
  const copy = { ...o };
  delete copy[key];
  return copy;
}

export function ReportForm({ categories, areas, user }: Props) {
  const [values, setValues] = useState(EMPTY);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [pin, setPin] = useState<Pin | null>(null);
  /** Name of a place typed and chosen in the location field; its pin goes with it. */
  const [place, setPlace] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const errorSummary = useRef<HTMLDivElement>(null);

  // The preview object URL is created in the event handler and revoked when replaced or on unmount.
  const previewRef = useRef<string | null>(null);
  function showImage(file: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = file ? URL.createObjectURL(file) : null;
    setImage(file);
    setPreview(previewRef.current);
  }
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function placePin(raw: Pin) {
    const p = roundPin(raw);
    const area = nearestArea(areas, p);
    if (!area) {
      setErrors((s) => ({ ...s, pin: "That spot is outside Kochi. Place the pin somewhere closer." }));
      return;
    }
    setPin(p);
    setPlace(null);
    setValues((s) => ({ ...s, area: area.slug }));
    setErrors((s) => omit(omit(s, "pin"), "area"));
  }

  function chooseArea(slug: string) {
    if (place) setPin(null);
    setPlace(null);
    setValues((s) => ({ ...s, area: slug }));
    setErrors((s) => omit(omit(s, "pin"), "area"));
  }

  function choosePlace(p: ChosenPlace) {
    setPin(roundPin(p));
    setPlace(p.name);
    setValues((s) => ({ ...s, area: p.area }));
    setErrors((s) => omit(omit(s, "pin"), "area"));
  }

  // A pin dropped on the safety map arrives through session storage.
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const p = parsePin(sessionStorage.getItem(PIN_HANDOFF_KEY) ?? "");
        sessionStorage.removeItem(PIN_HANDOFF_KEY);
        const area = p && nearestArea(areas, p);
        if (!p || !area) return;
        setPin(p);
        setMapOpen(true);
        setValues((s) => ({ ...s, area: area.slug }));
      } catch {
        /* storage blocked: the pin can be placed here instead */
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [areas]);

  // Soft, local-only warning while typing (the same rules the server applies).
  const privacyIssues = useMemo(() => {
    const text = values.description;
    if (text.trim().length < 12) return [];
    return localModerate(text).flags.filter((f) => f.type !== "spam");
  }, [values.description]);

  const set = (k: keyof typeof EMPTY) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const v = e.target instanceof HTMLInputElement && e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((s) => omit(s, k));
  };

  const pick = (k: "category") => (v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((s) => omit(s, k));
  };

  /** A photo from the gallery or the camera. */
  async function onPickImage(file: File) {
    setErrors((s) => omit(s, "image"));
    if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      setErrors((s) => ({ ...s, image: "Only JPG, PNG or WebP images are accepted." }));
      return;
    }
    const ready = await shrinkImage(file);
    if (ready.size > MAX_SEND_BYTES) {
      setErrors((s) => ({ ...s, image: `This image is ${(ready.size / 1024 / 1024).toFixed(1)} MB. Please choose one under 4 MB.` }));
      return;
    }
    showImage(ready);
  }

  function clearImage() {
    showImage(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const title = titleFrom(values.description);
    const parsed = reportSchema.safeParse({ ...values, title });
    if (!parsed.success) {
      const fe: Record<string, string> = {};
      for (const i of parsed.error.issues) if (i.path[0] !== "title") fe[String(i.path[0])] ??= i.message;
      setErrors((s) => ({ ...fe, ...(s.image ? { image: s.image } : {}) }));
      setFormError("Please fix the highlighted fields.");
      requestAnimationFrame(() => errorSummary.current?.focus());
      return;
    }
    if (errors.image) return;

    const body = new FormData();
    body.set("title", title);
    body.set("description", values.description);
    body.set("category", values.category);
    body.set("area", values.area);
    if (pin) body.set("pin", formatPin(pin));
    if (values.observedAt) body.set("observedAt", values.observedAt);
    if (values.contact) body.set("contact", values.contact);
    if (user && values.anonymous) body.set("anonymous", "true");
    if (image) body.set("image", image);

    setPending(true);
    const res = await apiFetch<SubmitResult>("/api/reports", { method: "POST", body });
    setPending(false);
    if (!res.ok) {
      setErrors(res.error.fieldErrors ?? {});
      setFormError(res.error.error);
      requestAnimationFrame(() => errorSummary.current?.focus());
      return;
    }
    setResult(res.data);
  }

  function reset() {
    setValues(EMPTY);
    clearImage();
    setPin(null);
    setPlace(null);
    setMapOpen(false);
    setErrors({});
    setFormError(null);
    setResult(null);
  }

  if (result) return <SubmittedPanel result={result} onAnother={reset} />;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-describedby="report-safety" aria-busy={pending}>
      <SafetyNotice />

      {formError && (
        <FormAlert ref={errorSummary}>
          {formError}
        </FormAlert>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField id="category" label="Type of concern" value={values.category} onChange={pick("category")} error={errors.category} options={categories.map((c) => ({ value: c.slug, label: c.name, colour: c.colour }))} placeholder="Choose a type" />
        <LocationField id="area" label="Location" areas={areas} area={values.area} place={place} error={errors.area} onArea={chooseArea} onPlace={choosePlace} onClear={() => chooseArea("")} />
      </div>

      <div className="space-y-2">
        <button type="button" onClick={() => setMapOpen((o) => !o)} aria-expanded={mapOpen} aria-controls="pin-map" className="btn tile tone-pink tone-ink w-full">
          <MapPin aria-hidden className="size-4" /> {mapOpen ? "Hide map" : pin ? "Change the pin" : "Add a pin on the map (optional)"}
        </button>
        {mapOpen && (
          <div id="pin-map" className="h-80 overflow-hidden rounded-2xl ring-2 ring-brand/30">
            <PinPicker pin={pin} centre={areas.find((x) => x.slug === values.area) ?? areas.find((x) => x.slug === "mg-road") ?? areas[0] ?? { lat: 9.97, lng: 76.28 }} onPick={placePin} />
          </div>
        )}
        {(mapOpen || pin) && (
          <div className="flex items-start justify-between gap-3 text-xs text-muted">
            <p>
              {pin ? "Pin added. Drag it to move it. " : "Drag the pin to the spot, or tap the map. "}
              It is rounded to about 100 m and shows on the public map if your report is published. Do not pin a home.
            </p>
            {pin && (
              <button type="button" onClick={() => (setPin(null), setPlace(null))} className="min-h-11 shrink-0 px-2 font-semibold text-danger-ink">
                Remove
              </button>
            )}
          </div>
        )}
        {errors.pin && (
          <p role="alert" className="field-error">
            {errors.pin}
          </p>
        )}
      </div>

      <TextArea
        id="description"
        label="What happened?"
        value={values.description}
        onChange={set("description")}
        error={errors.description}
        maxLength={DESCRIPTION_MAX}
        hint={
          <>
            Please leave out names, phone numbers, house numbers and vehicle numbers.{" "}
            <span aria-live="polite">
              {values.description.length}/{DESCRIPTION_MAX}
            </span>
          </>
        }
      />

      {privacyIssues.length > 0 && (
        <div role="status" className="rounded-xl bg-amber-500/10 p-3 text-sm text-muted ring-1 ring-amber-500/40">
          <p className="flex items-center gap-2 font-semibold text-amber-800">
            <ShieldAlert aria-hidden className="size-4 shrink-0" /> This may identify someone
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {privacyIssues.map((f) => (
              <li key={f.type + f.detail}>{f.detail}</li>
            ))}
          </ul>
          <p className="mt-1">Please remove these details. A moderator will remove them anyway before anything is published.</p>
        </div>
      )}

      <ImagePicker file={image} preview={preview} error={errors.image} onPick={onPickImage} onClear={clearImage} />

      <details className="rounded-2xl bg-tint p-4 ring-1 ring-edge" open={Boolean(errors.observedAt || errors.contact) || undefined}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">Add more details (optional)</summary>
        <div className="mt-4 space-y-5">
      <FormField
        id="observedAt"
        label="When did it happen?"
        type="datetime-local"
        value={values.observedAt}
        onChange={set("observedAt")}
        error={errors.observedAt}
      />

      <FormField
        id="contact"
        label="Your contact details"
        value={values.contact}
        onChange={set("contact")}
        error={errors.contact}
        maxLength={120}
        autoComplete="off"
        hint="Only moderators can see this. Leave it empty to stay fully anonymous."
      />

        </div>
      </details>

      {user ? (
        <div className="rounded-xl bg-tint p-3 ring-1 ring-edge">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-ink">
            <input type="checkbox" checked={values.anonymous} onChange={set("anonymous")} className="mt-0.5 size-5 shrink-0 accent-brand" />
            <span>
              <strong className="font-semibold">Do not link this report to my account.</strong> It will appear as “Anonymous citizen” instead of {user.alias}, and you
              will track it with the code only, not from your profile.
            </span>
          </label>
        </div>
      ) : (
        <p className="text-sm text-muted">
          You are not logged in. That is fine: you will get a tracking code to check the status.{" "}
          <Link href="/login?next=/report" className="font-semibold text-brand underline">
            Log in
          </Link>{" "}
          to also see it in your profile.
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-edge pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted">
          Nothing is published until a moderator reviews it. By submitting you agree to the{" "}
          <a href="/terms" target="_blank" className="font-semibold text-brand underline">
            terms
          </a>{" "}
          (
          <a href="/privacy#ai" target="_blank" className="font-semibold text-brand underline">
            how we process reports
          </a>
          ).
        </p>
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={pending}>
          {pending ? "Sending…" : "Send report"}
        </button>
      </div>
    </form>
  );
}

function SafetyNotice() {
  return (
    <div id="report-safety" className="rounded-2xl bg-danger/[0.07] p-4 text-sm text-muted ring-1 ring-danger/45">
      <p className="flex items-start gap-2">
        <AlertTriangle aria-hidden className="size-5 shrink-0 text-danger-ink" />
        <span className="min-w-0">
          <strong className="text-danger-ink">In an emergency, call 112 now.</strong> This form is not monitored live. Do not name individuals.
        </span>
      </p>
    </div>
  );
}

function TextArea({
  id,
  label,
  error,
  hint,
  ...rest
}: { id: string; label: string; error?: string; hint?: ReactNode } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <textarea id={id} rows={6} className="input min-h-36 resize-y" aria-invalid={error ? true : undefined} aria-describedby={describedBy} required {...rest} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

function SelectField({ id, label, error, ...rest }: { id: string; label: string; error?: string; value: string; onChange: (v: string) => void; options: SelectOption[]; placeholder: string }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <Select id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...rest} />
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

const PHOTO_BUTTON =
  "flex min-h-24 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-edge-strong bg-surface p-3 text-center text-base leading-snug hover:border-brand/40 focus-within:border-brand/40 focus-within:ring-2 focus-within:ring-brand/40";

function ImagePicker({
  file,
  preview,
  error,
  onPick,
  onClear,
}: {
  file: File | null;
  preview: string | null;
  error?: string;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const hintId = useId();
  const camera = useRef<HTMLInputElement>(null);
  const [filming, setFilming] = useState(false);
  const picked = (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = ""; // the same photo can be chosen again
    if (chosen) onPick(chosen);
  };
  // Phones and tablets have a good camera app; computers get a small camera window.
  const openCamera = () => (window.matchMedia("(pointer: coarse)").matches ? camera.current?.click() : setFilming(true));
  return (
    <div>
      <span className="label" id={`${hintId}-label`}>
        Image (optional)
      </span>
      {file && preview ? (
        <div data-picked-image className="flex items-center gap-3 rounded-xl bg-surface p-2 ring-1 ring-edge-strong">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
          <img src={preview} alt="Preview of the selected image" className="size-20 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium text-ink">{file.name}</p>
            <p className="text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB · location data will be removed</p>
          </div>
          <button type="button" onClick={onClear} className="btn btn-ghost size-11 shrink-0 p-0" aria-label="Remove image">
            <X aria-hidden className="size-5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={openCamera} className={PHOTO_BUTTON}>
            <Camera aria-hidden className="size-6 shrink-0 text-[#cf1f6f]" />
            <span className="font-semibold text-ink">Take a photo</span>
          </button>
          <label className={PHOTO_BUTTON}>
            <ImagePlus aria-hidden className="size-6 shrink-0 text-[#cf1f6f]" />
            <span className="font-semibold text-ink">Choose from gallery</span>
            <input
              type="file"
              accept={ACCEPTED_IMAGE_EXT}
              onChange={picked}
              className="sr-only"
              aria-describedby={[`${hintId}-hint`, error ? `${hintId}-error` : null].filter(Boolean).join(" ")}
            />
          </label>
          <input ref={camera} type="file" accept="image/*" capture="environment" onChange={picked} className="hidden" aria-hidden tabIndex={-1} />
          {filming && (
            <CameraDialog
              onClose={() => setFilming(false)}
              onPhoto={(photo) => {
                setFilming(false);
                onPick(photo);
              }}
            />
          )}
        </div>
      )}
      <p id={`${hintId}-hint`} className="mt-1 text-xs text-muted">
        Photo metadata such as GPS location is removed when you upload. Avoid faces, number plates and house fronts.
      </p>
      {error && (
        <p id={`${hintId}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

function SubmittedPanel({ result, onAnother }: { result: SubmitResult; onAnother: () => void }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(result.linkedToAccount);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    (heading.current?.closest("[data-scroller]") ?? window).scrollTo({ top: 0 });
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.trackingCode);
      setCopied(true);
      setSaved(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the code is still visible and selectable */
    }
  }

  return (
    <div data-unsaved-code={saved ? undefined : ""} className="space-y-5 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full tone-fill">
        <Check aria-hidden className="size-7" />
      </div>
      <div>
        <h2 ref={heading} tabIndex={-1} className="section-title text-ink focus:outline-none">
          Report submitted
        </h2>
        <p className="mx-auto mt-2 max-w-md text-muted">{result.message}</p>
      </div>
      <div className="tile tone-violet mx-auto max-w-sm p-4">
        <p className="text-sm font-semibold tone-ink">Your tracking code</p>
        <p className="mt-2" aria-live="polite">
          <TrackingCode code={result.trackingCode} size="lg" />
        </p>
        <button type="button" onClick={copy} className="btn tone-fill tone-violet mt-4 w-full">
          {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
          {copied ? "Copied" : "Copy code"}
        </button>
        <p className="mt-3 text-xs text-muted">
          Save this code. It is the only way to check an anonymous report. {result.linkedToAccount && "You can also see this report in your profile."}
        </p>
      </div>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <Link href={`/track?code=${encodeURIComponent(result.trackingCode)}`} className="btn btn-primary">
          Check status
        </Link>
        <button type="button" onClick={onAnother} className="btn btn-secondary">
          Report another concern
        </button>
        <Link href="/" className="btn btn-ghost">
          Back to feed
        </Link>
      </div>
    </div>
  );
}
