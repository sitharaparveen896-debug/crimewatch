/** What staff and trusted contacts see of an SOS alert. Shared by server and browser. */
export type SosStatus = "OPEN" | "RESPONDING" | "CLOSED" | "CANCELLED";

export interface SosView {
  id: string;
  status: SosStatus;
  /** Null when nobody was signed in on the phone. */
  person: { name: string; phone: string | null; /** Staff only */ email?: string } | null;
  spot: { lat: number; lng: number; metres: number; at: string } | null;
  /** Nearest area, when the location is in or around Kochi. */
  area: string | null;
  at: string;
  /** Changes when it was pressed again or the first location came in, so it rings again. */
  rang: string;
  handledBy: string | null;
}

/** Still needs somebody. */
export const isLive = (s: SosStatus) => s === "OPEN" || s === "RESPONDING";