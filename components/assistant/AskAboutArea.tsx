"use client";

import { MessageCircle } from "lucide-react";
import { OPEN_EVENT, type OpenDetail } from "@/components/assistant/open";

/** Opens the assistant with this area chosen. */
export function AskAboutArea({ slug }: { slug: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail: { area: slug } }))} className="btn btn-primary w-full">
      <MessageCircle aria-hidden className="size-[18px]" /> Ask the safety assistant
    </button>
  );
}
