import { getCurrentUser } from "@/lib/auth";
import StaffSiren from "@/components/sos/StaffSiren";

/** Reads the session, so it is rendered inside a <Suspense> boundary. */
export async function StaffWatch() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" || user?.role === "POLICE" ? <StaffSiren key={user.id} /> : null;
}