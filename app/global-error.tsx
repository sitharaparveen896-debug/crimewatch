"use client";

import { useEffect } from "react";

/** Last resort when the page frame itself fails. It replaces the root layout, so it carries its own styles. */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#e8f1fc", color: "#0d2230", fontFamily: "system-ui, sans-serif", fontSize: 17, lineHeight: 1.5 }}>
        <title>CrimeWatch Kochi</title>
        <main style={{ maxWidth: 420, padding: 16, textAlign: "center" }}>
          <h1 style={{ fontSize: 30, lineHeight: 1.2 }}>This page did not load</h1>
          <p>Something went wrong on our side. In an emergency, call <a href="tel:112" style={{ color: "#a81522", fontWeight: 700 }}>112</a>.</p>
          {/* A full page load on purpose: the app itself has failed here. */}
          {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
          <button type="button" onClick={() => window.location.assign("/")} style={{ minHeight: 48, padding: "0 20px", border: 0, borderRadius: 10, background: "#007a6c", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" }}>
            Open the home page
          </button>
        </main>
      </body>
    </html>
  );
}