"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Link2, MessageCircle, Share2, X as XIcon } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

/**
 * Share a post (FR-18): native share sheet where available, otherwise copy
 * link / WhatsApp / X. Only the post title is pre-filled, never the
 * allegation text.
 */
export function ShareButton({ postId, title, compact = false }: { postId: string; title: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const url = () => `${window.location.origin}/posts/${postId}`;
  const text = `Community safety awareness: ${title}`;

  async function onShare() {
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: text, url: url() });
      } catch {
        /* user cancelled */
      }
      return;
    }
    setOpen((o) => !o);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      toast("Link copied to clipboard.");
    } catch {
      toast("Could not copy automatically. Copy the address from your browser bar.", "error");
    }
    setOpen(false);
  }

  const itemCls = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-tint";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={onShare}
        aria-expanded={open}
        aria-controls={menuId}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted hover:bg-tint ${compact ? "min-w-11 justify-center" : ""}`}
        aria-label={`Share: ${title}`}
      >
        <Share2 aria-hidden className="size-4" />
        {!compact && <span>Share</span>}
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 bottom-full z-50 mb-2 w-52 rounded-2xl bg-surface p-2 shadow-xl ring-1 ring-edge">
          <button type="button" className={itemCls} onClick={copy}>
            <Link2 aria-hidden className="size-4" /> Copy link
          </button>
          <a
            className={itemCls}
            href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <MessageCircle aria-hidden className="size-4" /> WhatsApp
          </a>
          <a
            className={itemCls}
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url())}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <XIcon aria-hidden className="size-4" /> Post on X
          </a>
        </div>
      )}
    </div>
  );
}
