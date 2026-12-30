"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { relativeTime } from "@/lib/format";
import { useLocale } from "@/lib/i18n/client";
import { NearbyToggle } from "@/components/nearby/NearbyToggle";
import { PushToggle } from "@/components/push/PushToggle";
import { syncPush } from "@/components/push/push-client";
import type { NotificationItem } from "@/lib/queries/notifications";

interface Feed {
  scope: string;
  items: NotificationItem[];
}

const seenKey = (scope: string) => `cw-seen-${scope}`;

function readSeen(scope: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(seenKey(scope)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Header bell. "New" is remembered per account on this device, so no read state is stored on the server. */
export function NotificationBell() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const locale = useLocale();
  const scope = feed?.scope;

  // Keeps this device's login and language right for push notifications.
  useEffect(() => {
    if (scope) void syncPush(scope);
  }, [scope, locale]);

  const load = useCallback(async () => {
    const res = await apiFetch<Feed>("/api/notifications");
    setFailed(!res.ok);
    if (!res.ok) return;
    setFeed(res.data);
    setSeen(readSeen(res.data.scope));
  }, []);

  // On each page (which also covers login and logout), then every two minutes while visible.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 120_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, pathname]);

  // Highlights stay while the list is open, and clear when it closes.
  const close = useCallback(() => {
    setOpen(false);
    if (feed) setSeen(readSeen(feed.scope));
  }, [feed]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const items = feed?.items ?? [];
  const unread = items.filter((i) => !seen.includes(i.id)).length;

  function toggle() {
    if (open) return close();
    if (feed) {
      try {
        localStorage.setItem(seenKey(feed.scope), JSON.stringify(items.map((i) => i.id)));
      } catch {
        /* storage blocked: items simply stay marked as new */
      }
    }
    setOpen(true);
  }

  return (
    <div ref={root}>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="notifications"
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        className="relative grid size-11 place-items-center rounded-full text-ink hover:bg-tint"
      >
        <Bell aria-hidden className="size-5" />
        {unread > 0 && (
          <span aria-hidden className="absolute top-0.5 right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-xs leading-none font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <section
          id="notifications"
          aria-label="Notifications"
          className="absolute inset-x-2 top-full z-[1050] mt-2 max-h-[70vh] overflow-y-auto rounded-2xl bg-surface p-2 shadow-xl ring-1 ring-edge sm:left-auto sm:w-96"
        >
          <h2 className="card-title px-3 py-2 text-ink">Notifications</h2>
          <PushToggle className="mb-1" />
          <NearbyToggle className="mb-1" />
          {items.length === 0 ? (
            <p className="px-3 pb-3 text-sm text-muted">{failed ? "Could not load notifications. Please try again." : feed ? "You are all caught up." : "Loading…"}</p>
          ) : (
            <ul>
              {items.map((i) => (
                <li key={i.id}>
                  <Link href={i.href} onClick={close} className="flex gap-3 rounded-xl px-3 py-2.5 hover:bg-tint">
                    <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${seen.includes(i.id) ? "bg-transparent" : "bg-danger"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{i.title}</span>
                      <span className="line-clamp-2 text-sm text-muted">{i.text}</span>
                      <span className="block text-xs text-faint">{relativeTime(i.at)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
