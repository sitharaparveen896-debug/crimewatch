"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

/** Opens the results without reloading the page. The forms are plain GET forms, so they also work before scripts load. */
export function useFeedSearch() {
  const router = useRouter();
  const [searching, start] = useTransition();

  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(e.currentTarget)) {
      if (typeof value === "string" && value.trim()) params.set(key, value.trim());
    }
    // A new search starts with the best matches; "newest" is kept only when it was chosen for these words.
    const before = new URLSearchParams(window.location.search).get("q");
    if (params.get("sort") === "relevance" || (params.get("sort") === "newest" && params.get("q") !== before)) params.delete("sort");
    const query = params.toString();
    start(() => router.push(query ? `/?${query}` : "/"));
  }

  return { search, searching };
}
