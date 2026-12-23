import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();
async function main() {
  const users = await db.user.findMany({ where: { email: { in: ["citizen@demo.local", "admin@demo.local", "police@demo.local"] } }, select: { email: true, role: true, alias: true, passwordHash: true } });
  for (const u of users) {
    const pw = u.email.split("@")[0] + "123";
    console.log(`${u.email.padEnd(20)} role=${u.role.padEnd(6)} alias=${u.alias.padEnd(15)} password ok=${await bcrypt.compare(pw, u.passwordHash)} cost=${u.passwordHash.split("$")[2]}`);
  }
  const areas = await db.area.findMany({ select: { name: true, latitude: true, longitude: true, _count: { select: { reports: { where: { status: { in: ["PUBLISHED", "REFERRED"] } } } } } }, orderBy: { name: "asc" } });
  console.log("\nAreas (" + areas.length + "):");
  for (const a of areas) console.log(`  ${a.name.padEnd(18)} ${a.latitude.toFixed(4)}, ${a.longitude.toFixed(4)}  published=${a._count.reports}`);
  const byStatus = await db.report.groupBy({ by: ["status"], _count: true });
  console.log("\nReports by status:", byStatus.map((s) => `${s.status}=${s._count}`).join(", "));
  const sample = await db.report.findMany({ where: { status: "PUBLISHED" }, take: 3, orderBy: { publishedAt: "desc" }, select: { title: true, alias: true, isDemo: true, category: { select: { name: true } }, area: { select: { name: true } } } });
  console.log("\nLatest published:");
  for (const s of sample) console.log(`  [${s.category.name} · ${s.area.name}] ${s.title} — by ${s.alias} demo=${s.isDemo}`);
  const activeAlerts = await db.alert.count({ where: { expiresAt: { gt: new Date() }, startsAt: { lte: new Date() } } });
  console.log(`\nAlerts: active=${activeAlerts}, total=${await db.alert.count()}`);
  console.log("Referrals:", (await db.referral.findMany({ select: { policeStatus: true, report: { select: { status: true } } } })).map((r) => `${r.policeStatus}/${r.report.status}`).join(", "));
}
main().finally(() => db.$disconnect());
