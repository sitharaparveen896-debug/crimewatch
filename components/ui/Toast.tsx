"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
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
        {items.map((t) => {
          const Icon = t.variant === "success" ? CheckCircle2 : t.variant === "error" ? AlertTriangle : Info;
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-xl shadow-ink/15 ring-1 ${
                t.variant === "error"
                  ? "bg-surface text-danger-ink ring-danger/50"
                  : t.variant === "info"
                    ? "bg-surface text-ink ring-edge"
                    : "bg-surface text-ink ring-brand/40 [&>svg]:text-brand"
              }`}
            >
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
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
            </div>
          );
        })}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
