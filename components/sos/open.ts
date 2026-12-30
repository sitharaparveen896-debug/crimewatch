/** Opens the SOS screen from anywhere (SosButton.tsx listens). */
export const OPEN_SOS = "cw-sos-open";
export const openSos = () => window.dispatchEvent(new Event(OPEN_SOS));

/** Sent when the person really calls or messages from the SOS screen, so that a shared walk can show it. */
export const SOS_USED = "cw-sos-used";
export const sosUsed = () => window.dispatchEvent(new Event(SOS_USED));
