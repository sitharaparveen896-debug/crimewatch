import { apiFetch } from "@/lib/api-client";

/** Push notifications on this device: asking, subscribing and keeping the server up to date. */
export type PushState = "loading" | "unsupported" | "needs-install" | "blocked" | "off" | "on";

const SYNC_KEY = "cw-push-sync";
const lang = () => document.documentElement.lang || "en";

function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function subscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function readPushState(): Promise<PushState> {
  if (!supported()) {
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent);
    return apple && !window.matchMedia("(display-mode: standalone)").matches ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  return (await subscription()) ? "on" : "off";
}

function remember(scope: string | null) {
  try {
    if (scope === null) localStorage.removeItem(SYNC_KEY);
    else localStorage.setItem(SYNC_KEY, `${scope}|${lang()}`);
  } catch {
    /* storage blocked: the device is sent again next time */
  }
}

const save = (sub: PushSubscription) => apiFetch("/api/push", { method: "POST", json: { ...sub.toJSON(), lang: lang() } });

/** Must run from a tap: browsers only ask for permission then. Returns an error text, or null when it worked. */
export async function turnPushOn(greeting: { title: string; body: string }): Promise<string | null> {
  if ((await Notification.requestPermission()) !== "granted") return "Notifications were not allowed on this device.";
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const reg = await navigator.serviceWorker.ready;
    const res = await apiFetch<{ key: string }>("/api/push");
    if (!res.ok) return res.error.error;
    // An old subscription may belong to an earlier server key.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: res.data.key });
    const saved = await save(sub);
    if (!saved.ok) {
      await sub.unsubscribe();
      return saved.error.error;
    }
    remember(null); // the bell links the device to the login on its next check
    await reg.showNotification(greeting.title, { body: greeting.body, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "welcome" });
    return null;
  } catch {
    return "Could not turn on notifications. Please try again.";
  }
}

export async function turnPushOff(): Promise<string | null> {
  const sub = await subscription();
  if (!sub) return null;
  const res = await apiFetch("/api/push", { method: "DELETE", json: { endpoint: sub.endpoint } });
  await sub.unsubscribe();
  remember(null);
  return res.ok ? null : res.error.error;
}

/** After a login, logout or language change, tells the server which login and language this device has now. */
export async function syncPush(scope: string): Promise<void> {
  if (!supported() || Notification.permission !== "granted") return;
  try {
    if (localStorage.getItem(SYNC_KEY) === `${scope}|${lang()}`) return;
  } catch {
    return;
  }
  const sub = await subscription();
  if (sub && (await save(sub)).ok) remember(scope);
}
