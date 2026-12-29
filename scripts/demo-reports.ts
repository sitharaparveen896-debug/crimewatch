/**
 * Adds one made-up report per area, with an Unsplash photo, marked isDemo so the
 * site labels it "Demo content". Safe on a live database: it only touches rows
 * with the fixed ids below, and running it twice changes nothing.
 *
 *   npx tsx --env-file=.env --env-file=.env.local scripts/demo-reports.ts            add
 *   npx tsx --env-file=.env --env-file=.env.local scripts/demo-reports.ts --remove   delete them and their photos
 *
 * Photos: Unsplash licence (free to use, credit not required). They are
 * illustrations, not pictures of the places or events described.
 */
import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { generateTrackingCode } from "../lib/ids";

const db = new PrismaClient();
const HOUR = 3_600_000;

interface Demo {
  area: string;
  category: string;
  /** images.unsplash.com/photo-<this> */
  photo: string;
  hoursAgo: number;
  /** Offset of the approximate pin from the area centre, in degrees */
  pin: [number, number];
  title: string;
  summary: string;
  description: string;
}

const DEMOS: Demo[] = [
  { area: "mg-road", category: "theft-robbery", photo: "1512941937669-90a1b58e7e9c", hoursAgo: 5, pin: [0.003, 0.001], title: "Phone snatching attempt near a busy bus stop", summary: "A phone was nearly pulled from a commuter's hand by a passing two-wheeler during the evening rush.", description: "While waiting for a bus in the evening rush, a commuter's phone was nearly pulled away by someone on a passing two-wheeler. Nobody was hurt. Stand back from the road edge and keep your phone in a bag until the bus arrives." },
  { area: "kakkanad", category: "harassment", photo: "1596176530529-78163a4f7af2", hoursAgo: 14, pin: [-0.004, 0.005], title: "Dark stretch of road feels unsafe after 10 pm", summary: "Late-shift workers feel unsafe on a poorly lit walking route and have been followed for short distances.", description: "Several street lights are out on a walking route used by late-shift workers. Two people said they were followed for a short distance this week. Walk in groups, share your live location and call 1091 if you need help." },
  { area: "edappally", category: "theft-robbery", photo: "1573348722427-f1d6819fdf98", hoursAgo: 27, pin: [0.002, -0.004], title: "Bags taken from parked cars", summary: "Bags left on car seats were taken from a covered parking area over the weekend.", description: "Bags left in plain sight on car seats were taken from a covered parking area over the weekend. Keep valuables out of sight, check that the doors are locked and park near a staffed exit." },
  { area: "thrikkakara", category: "cybercrime", photo: "1526374965328-7f61d4dc18c5", hoursAgo: 39, pin: [0.003, 0.003], title: "Callers posing as bank staff ask for OTPs", summary: "Residents are getting calls from people posing as bank staff who ask for a one-time password.", description: "Several residents had calls saying their account would be blocked unless they read out a one-time password. No bank asks for an OTP by phone. Hang up, and if money has gone, call 1930 straight away." },
  { area: "fort-kochi", category: "public-nuisance", photo: "1593693397690-362cb9666fc2", hoursAgo: 52, pin: [-0.001, 0.003], title: "Visitors pressured to pay extra after boat trips", summary: "Visitors were asked for much more than the agreed price at the end of a boat trip.", description: "Two groups of visitors said the price of a boat trip went up sharply once it was over, and that they felt pressured to pay. Agree the full price in writing first and book through a registered operator." },
  { area: "kaloor", category: "theft-robbery", photo: "1558981403-c5f9899a28bc", hoursAgo: 66, pin: [-0.003, 0.002], title: "Motorcycle stolen from roadside parking", summary: "A motorcycle parked by the road during an evening event was gone when the owner returned.", description: "A motorcycle left at the roadside during an evening event was missing two hours later. Only the handlebar lock had been used. Add a disc lock and use attended parking on event days." },
  { area: "vyttila", category: "harassment", photo: "1570125909232-eb263c188f7e", hoursAgo: 80, pin: [0.002, -0.003], title: "Unwanted comments at a late-night bus bay", summary: "Passengers waiting for late buses reported unwanted comments in a quiet corner of the bus bays.", description: "Passengers waiting for late buses said a small group made repeated unwanted comments in a quiet corner. Wait near the staffed counter, stay in lit areas and tell security or call 1091." },
  { area: "kalamassery", category: "traffic-safety", photo: "1515162816999-a0c47dc192f7", hoursAgo: 95, pin: [-0.004, -0.002], title: "Deep pothole hidden by rainwater", summary: "A deep pothole fills with water after rain and has caused at least one two-wheeler to fall.", description: "A deep pothole on a busy road is impossible to see when it fills with rainwater. A two-wheeler rider fell there but was not badly hurt. Slow down after rain and keep away from the left edge." },
  { area: "marine-drive", category: "cybercrime", photo: "1511707171634-5f897ff02aa9", hoursAgo: 118, pin: [0.002, 0.003], title: "Payment QR code covered with a different one", summary: "A sticker with a different QR code was found over a stall's own payment code.", description: "A stall owner found a sticker with someone else's QR code over their own, so customer payments went to a stranger. Check the name on the screen before you pay. Stall owners should check their code every morning." },
  { area: "ernakulam-south", category: "human-trafficking", photo: "1504384308090-c894fdcc538d", hoursAgo: 140, pin: [0.003, 0.002], title: "Overseas job offer that asks for passports", summary: "Job seekers were offered office work abroad and told to hand over their passports the same day.", description: "Job seekers near the station were offered office work abroad and told to hand over their passports the same day. Never give your passport to an agent. Check that the recruiter is registered, and call 112 if someone is in danger." },
  { area: "mattancherry", category: "theft-robbery", photo: "1533900298318-6b8da08a523e", hoursAgo: 165, pin: [0.002, 0.002], title: "Purses taken in a crowded market lane", summary: "Two shoppers lost purses from open bags in a crowded market lane.", description: "Two shoppers noticed their purses were missing after walking through a packed market lane. Both had been in open shoulder bags. Zip your bag, wear it in front and carry only the cash you need." },
  { area: "palarivattom", category: "traffic-safety", photo: "1517732306149-e8f829eb588a", hoursAgo: 190, pin: [-0.002, 0.003], title: "Vehicles ignoring the pedestrian signal", summary: "Vehicles often keep moving through the crossing while the pedestrian signal is green.", description: "At peak hours, vehicles often keep moving through the crossing after the pedestrian signal turns green. Older people find it hard to cross. Wait until traffic has fully stopped, and cross in a group." },
  { area: "panampilly-nagar", category: "traffic-safety", photo: "1465447142348-e9952c393450", hoursAgo: 215, pin: [0.002, -0.002], title: "Speeding through residential roads at night", summary: "Residents say vehicles use inner roads as a shortcut and drive too fast late at night.", description: "Residents say vehicles use the inner roads as a shortcut to the main road and drive too fast after 11 pm. Wear light colours when walking at night, and keep children away from the road edge." },
  { area: "kadavanthra", category: "cybercrime", photo: "1563013544-824ae1b704d3", hoursAgo: 240, pin: [-0.002, 0.002], title: "Fake shopping site takes payment and disappears", summary: "Residents paid for goods on a discount site that stopped working soon afterwards.", description: "Three residents paid by card on a site advertising very large discounts. Nothing arrived, and the site has since gone offline. Look for reviews elsewhere, prefer cash on delivery with new sellers, and report fraud on 1930." },
  { area: "aluva", category: "other", photo: "1590050752117-238cb0fb12b1", hoursAgo: 270, pin: [-0.003, -0.002], title: "Slippery riverbank after sunset", summary: "The riverbank steps are slippery and unlit, and a visitor slipped there after sunset.", description: "The steps by the river are covered in moss and have no light after sunset. A visitor slipped last week but was helped out quickly. Stay off the lower steps after dark and keep children within reach." },
  { area: "tripunithura", category: "theft-robbery", photo: "1582510003544-4d00b7f74220", hoursAgo: 300, pin: [0.002, -0.003], title: "Chain theft in festival crowds", summary: "A gold chain was lost in a tightly packed festival crowd, and theft is suspected.", description: "A visitor noticed that a gold chain was missing after leaving a tightly packed festival crowd. Theft is suspected. Leave jewellery at home on festival days, and agree on a meeting point with your family." },
];

const idOf = (d: Demo) => `demoreport${d.area.replace(/-/g, "")}`;
const fileOf = (d: Demo) => `${createHash("md5").update(idOf(d)).digest("hex")}.webp`;

function storage() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY.");
  return { base: `${url}/storage/v1/object/report-images`, headers: { apikey: key, authorization: `Bearer ${key}` } };
}

async function upload(d: Demo) {
  const photo = await fetch(`https://images.unsplash.com/photo-${d.photo}?w=1600&q=80&fm=jpg`, { signal: AbortSignal.timeout(60_000) });
  if (!photo.ok) throw new Error(`Unsplash returned ${photo.status} for ${d.photo}`);
  const webp = await sharp(Buffer.from(await photo.arrayBuffer()))
    .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
  const s = storage();
  const res = await fetch(`${s.base}/${fileOf(d)}`, {
    method: "POST",
    headers: { ...s.headers, "content-type": "image/webp", "x-upsert": "true" },
    body: new Uint8Array(webp),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Image storage returned ${res.status}`);
}

async function add() {
  const areas = new Map((await db.area.findMany()).map((a) => [a.slug, a]));
  const categories = new Map((await db.category.findMany()).map((c) => [c.slug, c.id]));
  const existing = new Set((await db.report.findMany({ where: { id: { in: DEMOS.map(idOf) } }, select: { id: true } })).map((r) => r.id));
  const missing = DEMOS.filter((d) => !existing.has(idOf(d)));
  for (const d of missing) if (!areas.has(d.area) || !categories.has(d.category)) throw new Error(`Unknown area or category: ${d.area}, ${d.category}`);
  // Photos four at a time; database rows one by one, because the live connection pool is small.
  for (let i = 0; i < missing.length; i += 4) await Promise.all(missing.slice(i, i + 4).map(upload));
  let added = 0;
  for (const d of missing) {
    const area = areas.get(d.area)!;
    const categoryId = categories.get(d.category)!;
    const publishedAt = new Date(Date.now() - d.hoursAgo * HOUR);
    await db.report.create({
      data: {
        id: idOf(d),
        title: d.title,
        description: d.description,
        publishedSummary: d.summary,
        imagePath: `/uploads/reports/${fileOf(d)}`,
        status: "PUBLISHED",
        categoryId,
        areaId: area.id,
        alias: "Demo resident",
        trackingCode: generateTrackingCode(),
        observedAt: new Date(publishedAt.getTime() - 6 * HOUR),
        approxLat: area.latitude,
        approxLng: area.longitude,
        pinLat: Math.round((area.latitude + d.pin[0]) * 1000) / 1000,
        pinLng: Math.round((area.longitude + d.pin[1]) * 1000) / 1000,
        aiRiskLevel: "low",
        isDemo: true,
        createdAt: new Date(publishedAt.getTime() - 2 * HOUR),
        publishedAt,
      },
    });
    added++;
    console.log(`added ${d.area}: ${d.title}`);
  }
  if (added) await db.auditLog.create({ data: { action: "DEMO_REPORTS_ADDED", targetType: "SYSTEM", details: JSON.stringify({ added }) } });
  console.log(`${added} added, ${existing.size} already there.`);
}

async function remove() {
  const { count } = await db.report.deleteMany({ where: { id: { in: DEMOS.map(idOf) }, isDemo: true } });
  const s = storage();
  for (const d of DEMOS) await fetch(`${s.base}/${fileOf(d)}`, { method: "DELETE", headers: s.headers });
  await db.auditLog.create({ data: { action: "DEMO_REPORTS_REMOVED", targetType: "SYSTEM", details: JSON.stringify({ count }) } });
  console.log(`${count} removed.`);
}

(process.argv.includes("--remove") ? remove() : add())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
