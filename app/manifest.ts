import type { MetadataRoute } from "next";

/** Lets phones install the site as an app. The Android app in /android opens the same start page. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CrimeWatch Kochi",
    short_name: "CrimeWatch",
    description: "Reviewed community safety reports, area safety map, alerts and tips for Kochi.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0f665c",
    theme_color: "#a81522",
    categories: ["news", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Report a concern", url: "/report" },
      { name: "Safety map", url: "/map" },
      { name: "Alerts & tips", url: "/alerts" },
    ],
  };
}
