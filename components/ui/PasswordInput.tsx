"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Password input with an eye button that shows or hides the typed text. */
export function PasswordInput({ className = "input", ...input }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input {...input} type={visible ? "text" : "password"} className={`${className} pr-12`} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={input.id}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-2xl text-muted hover:text-ink"
      >
        <Icon aria-hidden className="size-[18px]" />
      </button>
    </div>
  );
}
