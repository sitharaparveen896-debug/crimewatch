"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type ToggleEvent } from "react";
import { Link2, Share2, Smartphone } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

const MENU_WIDTH = 256;
const MENU_HEIGHT = 330;

/** Brand marks (Simple Icons, CC0). Lucide has no brand icons. */
const MARKS = {
  whatsapp:
    "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
  facebook:
    "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
  x: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
};

function Mark({ name, colour }: { name: keyof typeof MARKS; colour: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill={colour}>
      <path d={MARKS[name]} />
    </svg>
  );
}

function InstagramMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="none" stroke="#c13584" strokeWidth="2.2">
      <rect x="2" y="2" width="20" height="20" rx="5.5" />
      <circle cx="12" cy="12" r="4.6" />
      <circle cx="17.6" cy="6.4" r="0.6" fill="#c13584" />
    </svg>
  );
}

/**
 * Share a post (FR-18). Only the post title is pre-filled, never the
 * allegation text. The menu is a native popover, so no card can cut it off and
 * Escape or a click outside closes it.
 */
export function ShareButton({ postId, title, compact = false }: { postId: string; title: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const toast = useToast();

  // The menu stays where it opened, so scrolling the page closes it.
  useEffect(() => {
    if (!open) return;
    const close = () => menu.current?.hidePopover();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function place(e: ToggleEvent<HTMLDivElement>) {
    if (e.newState !== "open" || !button.current) return;
    const at = button.current.getBoundingClientRect();
    const style = e.currentTarget.style;
    style.left = `${Math.max(8, Math.min(at.right - MENU_WIDTH, document.documentElement.clientWidth - MENU_WIDTH - 8))}px`;
    const below = window.innerHeight - at.bottom > MENU_HEIGHT + 16;
    style.top = `${below ? at.bottom + 8 : Math.max(8, at.top - MENU_HEIGHT - 8)}px`;
    setOpen(true);
  }

  const close = () => menu.current?.hidePopover();

  async function copy(done: string) {
    try {
      await navigator.clipboard.writeText(link());
      toast(done);
    } catch {
      toast("Could not copy automatically. Copy the address from your browser bar.", "error");
    }
    close();
  }

  const link = () => `${window.location.origin}/posts/${postId}`;
  const text = `Community safety awareness: ${title}`;

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={menuId}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-muted hover:bg-tint ${compact ? "min-w-11 justify-center" : ""}`}
        aria-label={`Share: ${title}`}
      >
        <Share2 aria-hidden className="size-5" />
        {!compact && <span>Share</span>}
      </button>
      <div
        ref={menu}
        id={menuId}
        popover="auto"
        onBeforeToggle={place}
        onToggle={(e) => e.newState === "closed" && setOpen(false)}
        style={{ width: MENU_WIDTH, maxHeight: MENU_HEIGHT }}
        className="inset-auto m-0 overflow-y-auto rounded-2xl bg-surface p-2 text-ink shadow-xl ring-1 ring-edge-strong"
      >
        {open && (
          <>
            <ShareLink href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link()}`)}`} onClick={close} icon={<Mark name="whatsapp" colour="#128c4b" />}>
              WhatsApp
            </ShareLink>
            <ShareLink href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link())}`} onClick={close} icon={<Mark name="facebook" colour="#0866ff" />}>
              Facebook
            </ShareLink>
            {/* Instagram has no web address for sharing a link, so the link is copied first. */}
            <ShareLink href="https://www.instagram.com/" onClick={() => void copy("Link copied. Paste it into your Instagram story, bio or message.")} icon={<InstagramMark />} note="Copies the link to paste">
              Instagram
            </ShareLink>
            <ShareLink href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link())}`} onClick={close} icon={<Mark name="x" colour="#0d2230" />}>
              X
            </ShareLink>
            <button type="button" className={itemCls} onClick={() => void copy("Link copied to clipboard.")}>
              <Link2 aria-hidden className="size-5 text-brand" /> Copy link
            </button>
            {typeof navigator.share === "function" && (
              <button
                type="button"
                className={itemCls}
                onClick={() => {
                  close();
                  navigator.share({ title: text, url: link() }).catch(() => {}); // closed by the visitor
                }}
              >
                <Smartphone aria-hidden className="size-5 text-brand" /> More apps
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

const itemCls = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-ink hover:bg-tint";

function ShareLink({ href, icon, note, onClick, children }: { href: string; icon: ReactNode; note?: string; onClick: () => void; children: ReactNode }) {
  return (
    <a className={itemCls} href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>
      {icon}
      <span className="leading-tight">
        {children}
        {note && <span className="block text-xs font-normal text-muted">{note}</span>}
      </span>
    </a>
  );
}
