// Service worker for push notifications only. It does not store pages, so the site always loads fresh.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try {
    m = e.data?.json() ?? {};
  } catch {
    /* unreadable message: the general text below is shown */
  }
  e.waitUntil(
    self.registration.showNotification(m.title || "CrimeWatch Kochi", {
      body: m.body || "",
      tag: m.tag || "crimewatch",
      renotify: true,
      // An SOS stays on the screen until somebody looks at it.
      ...(String(m.tag).startsWith("sos-") && { requireInteraction: true, vibrate: [600, 200, 600, 200, 600, 200, 1000] }),
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: m.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Only pages of this site can be opened.
  const target = new URL(e.notification.data?.url || "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window" });
      for (const c of open) {
        try {
          await c.focus();
          await c.navigate(url);
          return;
        } catch {
          /* that tab cannot be used: try the next one */
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
