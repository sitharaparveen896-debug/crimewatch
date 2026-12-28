"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  /** Optional dot, e.g. a concern level or category colour. */
  colour?: string;
}

interface Props {
  id: string;
  options: SelectOption[];
  name?: string;
  /** Controlled value. Use defaultValue in plain GET forms. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const noSubscribe = () => () => {};
/** Space the bottom bar takes on phones, so the list never opens behind it. */
const BOTTOM_BAR = 88;

/**
 * Custom dropdown (combobox + listbox) with full keyboard support. The server
 * sends a native select, so forms still work before or without JavaScript.
 * Label it with <label htmlFor={id}>, not by wrapping it.
 */
export function Select({ id, options, name, value, defaultValue = "", onChange, placeholder, ...aria }: Props) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [inner, setInner] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();
  const current = value ?? inner;
  const selected = options.find((o) => o.value === current);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  if (!hydrated) {
    return (
      <select id={id} name={name} defaultValue={current} className="input" {...aria}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  function show() {
    const box = root.current?.getBoundingClientRect();
    if (box) {
      const below = window.innerHeight - box.bottom - BOTTOM_BAR;
      setUp(below < 220 && box.top > below);
    }
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  }

  function choose(o: SelectOption | undefined) {
    setOpen(false);
    if (!o || o.value === current) return;
    // Flushed so the hidden input is up to date if onChange submits the form.
    flushSync(() => setInner(o.value));
    onChange?.(o.value);
  }

  function onKeyDown(e: KeyboardEvent) {
    const last = options.length - 1;
    const isType = e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (isType) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (!open) show();
      if (hit >= 0) setActive(hit);
      return;
    }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Tab") return setOpen(false);
    const next = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      setActive(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div ref={root} className="relative">
      {name && <input type="hidden" name={name} value={current} />}
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={`input flex items-center gap-1.5 !px-3 text-left ${open ? "border-brand ring-2 ring-brand/25" : ""}`}
        {...aria}
      >
        {selected?.colour && <Dot colour={selected.colour} />}
        <span className={`min-w-0 flex-1 truncate ${selected ? "" : "text-faint"}`}>{selected?.label ?? placeholder ?? "Choose"}</span>
        <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-brand text-white">
          <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <m.ul
            ref={list}
            id={listId}
            role="listbox"
            aria-label="Options"
            initial={{ opacity: 0, y: up ? 8 : -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute inset-x-0 z-[60] max-h-72 overflow-y-auto overscroll-contain rounded-2xl bg-surface p-1.5 shadow-xl ring-1 ring-edge-strong ${up ? "bottom-full mb-2 origin-bottom" : "top-full mt-2 origin-top"}`}
          >
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o.value === current}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(o)}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-[0.9375rem] leading-tight ${
                  o.value === current ? "bg-brand font-semibold text-white" : i === active ? "bg-tint-hover text-ink" : "text-ink"
                } ${i === active && o.value === current ? "ring-2 ring-brand-strong ring-inset" : ""}`}
              >
                {o.colour && <Dot colour={o.colour} />}
                <span className="min-w-0 flex-1 break-words">{o.label}</span>
                {o.value === current && <Check aria-hidden className="size-4 shrink-0" />}
              </li>
            ))}
          </m.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function Dot({ colour }: { colour: string }) {
  return <span aria-hidden className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: colour }} />;
}
