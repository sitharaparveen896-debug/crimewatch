"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

type Variant = "success" | "error" | "info";
export interface ToastAction {
  label: string;
  href: string;
}
interface ToastItem {
  id: number;
  message: string;
  variant: Variant;
  action?: ToastAction;
}

type ToastFn = (message: string, variant?: Variant, action?: ToastAction) => void;
const ToastContext = createContext<ToastFn | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (message: string, variant: Variant = "success", action?: ToastAction) => {
      const id = nextId.current++;
      setItems((all) => [...all.slice(-2), { id, message, variant, action }]);
      window.setTimeout(() => dismiss(id), action ? 8000 : 5000);
    },
    [dismiss],
  );

  const value = useMemo(() => toast, [toast]);

  return (
    <ToastContext value={value}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[1100] flex flex-col items-center gap-2 px-4 sm:items-end lg:bottom-6"
      >
        <AnimatePresence>
        {items.map((t) => {
          const Icon = t.variant === "success" ? CheckCircle2 : t.variant === "error" ? AlertTriangle : Info;
          return (
            <m.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 28, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl px-4 py-3.5 text-sm font-medium text-white shadow-xl shadow-ink/25 ${
                t.variant === "error"
                  ? "bg-danger-ink"
                  : t.variant === "info"
                    ? "tone-fill tone-blue"
                    : "tone-fill tone-teal"
              }`}
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              <p className="flex-1">
                {t.message}
                {t.action && (
                  <>
                    {" "}
                    <a href={t.action.href} className="font-semibold underline">
                      {t.action.label}
                    </a>
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="-m-2 grid size-8 place-items-center rounded-lg opacity-80 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X aria-hidden className="size-4" />
              </button>
            </m.div>
          );
        })}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
