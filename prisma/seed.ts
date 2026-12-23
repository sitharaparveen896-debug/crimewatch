/**
 * CrimeWatch Kochi — demo seed.
 *
 * Demo mode (default) wipes every table, then recreates everything, so it
 * refuses to run on a database that has users unless SEED_RESET=yes.
 * `--live` never deletes: it fills an EMPTY database with settings, areas,
 * categories, tips and the staff accounts from ADMIN_EMAIL / ADMIN_PASSWORD
 * and POLICE_EMAIL / POLICE_PASSWORD, with no demo posts or logins. Run with `npm run db:seed` (or `npm run db:reset` to also
 * recreate the schema).
 *
 * ALL CONTENT HERE IS GENERIC DEMO DATA. No real people, no real incidents.
 * Posts are written as neutral awareness notes and flagged isDemo = true,
 * which the UI labels as "Demo content" (SRS section 9, evaluator note).
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  BCRYPT_COST,
  CONCERN_SETTINGS_KEY,
  DEFAULT_CATEGORIES,
  DEFAULT_CONCERN_THRESHOLDS,
  REACTION_TYPES,
} from "../lib/constants";
import { generateTrackingCode } from "../lib/ids";
import { DUPLICATE_WINDOW_DAYS, findDuplicates, localAnalyzeReport } from "../lib/ai/local";

const db = new PrismaClient();

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const daysAgo = (d: number, hour = 18) => {
  const t = new Date(now - d * DAY);
  t.setHours(hour, (d * 7) % 60, 0, 0);
  return t;
};

// Deterministic PRNG so reseeding yields the same reactions/aliases.
let seedState = 20261218;
function rand() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}

/* ------------------------------------------------------------------ */
/* Areas — approximate neighbourhood centres (verify before real use). */
/* ------------------------------------------------------------------ */
const AREAS = [
  { slug: "mg-road", name: "MG Road", lat: 9.9762, lng: 76.2823, radius: 900, description: "Central commercial corridor of Ernakulam with shops, offices and heavy foot traffic." },
  { slug: "ernakulam-south", name: "Ernakulam South", lat: 9.9667, lng: 76.2915, radius: 900, description: "Area around Ernakulam Junction (South) railway station and the KSRTC stand." },
  { slug: "kaloor", name: "Kaloor", lat: 9.9971, lng: 76.2999, radius: 1000, description: "Busy junction with the stadium, private bus stand and markets." },
  { slug: "kadavanthra", name: "Kadavanthra", lat: 9.9663, lng: 76.3002, radius: 900, description: "Residential and commercial neighbourhood with the GCDA complex." },
  { slug: "edappally", name: "Edappally", lat: 10.0261, lng: 76.3086, radius: 1200, description: "Major junction with large malls, the toll area and the NH 66 bypass." },
  { slug: "kakkanad", name: "Kakkanad", lat: 10.0159, lng: 76.3419, radius: 1600, description: "IT hub with Infopark, the Collectorate and many hostels and PGs." },
  { slug: "aluva", name: "Aluva", lat: 10.1076, lng: 76.3516, radius: 1500, description: "Northern town with a major railway station, metro terminus and riverside." },
  { slug: "fort-kochi", name: "Fort Kochi", lat: 9.9658, lng: 76.2421, radius: 1100, description: "Heritage and tourist area with the beach, ferry jetty and homestays." },
  { slug: "mattancherry", name: "Mattancherry", lat: 9.958, lng: 76.2592, radius: 1000, description: "Historic trading quarter with markets, warehouses and tourist streets." },
  { slug: "thrikkakara", name: "Thrikkakara", lat: 10.0347, lng: 76.329, radius: 1200, description: "Municipality near Kakkanad with colleges and residential areas." },
  { slug: "kalamassery", name: "Kalamassery", lat: 10.0515, lng: 76.315, radius: 1400, description: "Industrial and educational area along the Aluva–Edappally corridor." },
  { slug: "vyttila", name: "Vyttila", lat: 9.9674, lng: 76.3198, radius: 1000, description: "Mobility hub and busy junction for inter-city buses and the metro." },
  { slug: "palarivattom", name: "Palarivattom", lat: 10.0042, lng: 76.3076, radius: 900, description: "Junction on the bypass with offices, shops and residential lanes." },
  { slug: "marine-drive", name: "Marine Drive", lat: 9.9811, lng: 76.2775, radius: 800, description: "Waterfront walkway and shopping area facing the backwaters." },
  { slug: "panampilly-nagar", name: "Panampilly Nagar", lat: 9.958, lng: 76.295, radius: 800, description: "Planned residential area with cafés, parks and walking avenues." },
  { slug: "tripunithura", name: "Tripunithura", lat: 9.9439, lng: 76.3494, radius: 1400, description: "Historic temple town in the east with a busy market and railway station." },
];

/* ------------------------------------------------------------------ */
/* Demo users                                                          */
/* ------------------------------------------------------------------ */
const DEMO_USERS = [
  { email: "citizen@demo.local", password: "citizen123", name: "Demo Citizen", role: "USER", alias: "Citizen-4821" },
  { email: "admin@demo.local", password: "admin123", name: "Demo Admin", role: "ADMIN", alias: "Moderator-1001" },
  { email: "police@demo.local", password: "police123", name: "Demo Police Liaison", role: "POLICE", alias: "Liaison-2001" },
] as const;

// Extra residents used only to author demo comments/reactions. Their
// passwords are random and unusable — they cannot be logged into.
const RESIDENT_ALIASES = ["Citizen-1374", "Citizen-2290", "Citizen-3157", "Citizen-6642", "Citizen-7718"];

/* ------------------------------------------------------------------ */
/* Approved / published awareness posts                                */
/* ------------------------------------------------------------------ */
interface PostSeed {
  key: string;
  title: string;
  description: string;
  summary: string;
  category: string;
  area: string;
  days: number;
  hour?: number;
  image?: boolean;
  byCitizen?: boolean;
}

const PUBLISHED: PostSeed[] = [
  {
    key: "mg-phone",
    title: "Stay alert for phone snatching near busy bus stops",
    description:
      "Several residents have mentioned feeling uneasy about phones being held near the road edge at crowded bus stops along MG Road in the evening rush. This is a general reminder to keep phones away from the kerb side and stay aware of passing two-wheelers.",
    summary: "Community members raised a concern about phone snatching risk at crowded MG Road bus stops during the evening rush.",
    category: "theft-robbery",
    area: "mg-road",
    days: 2,
    image: true,
    byCitizen: true,
  },
  {
    key: "mg-substances",
    title: "Awareness: suspicious substance selling reported near shopping lanes",
    description:
      "A concern was reported about possible substance-related activity in narrow lanes behind shopping areas late at night. Parents of students are encouraged to talk with young people about peer pressure and to report anything concrete to the police rather than confronting anyone.",
    summary: "A concern about possible late-night substance-related activity in side lanes was reported; residents are advised to report specifics to police.",
    category: "drug-trafficking",
    area: "mg-road",
    days: 6,
    hour: 22,
    image: true,
  },
  {
    key: "mg-harass",
    title: "Evening harassment concern on a crowded footpath",
    description:
      "Community members noted unwanted comments directed at women walking alone after 8 pm on a crowded footpath stretch. Walking in groups, using well-lit routes and saving the 1091 helpline is recommended.",
    summary: "Concern raised about unwanted comments towards women walking alone after 8 pm; well-lit routes and the 1091 helpline are recommended.",
    category: "harassment",
    area: "mg-road",
    days: 11,
    hour: 20,
  },
  {
    key: "south-pickpocket",
    title: "Pickpocketing risk around station entrances at peak hours",
    description:
      "Travellers have shared that crowding at station entrances during peak train arrivals makes it easy to lose wallets. Keep wallets in front pockets and bags zipped while queueing.",
    summary: "Travellers flagged pickpocketing risk at crowded station entrances during peak arrivals.",
    category: "theft-robbery",
    area: "ernakulam-south",
    days: 4,
    image: true,
  },
  {
    key: "south-job-offer",
    title: "Be cautious of on-the-spot overseas job offers",
    description:
      "A concern was shared about people approaching job seekers near transport hubs with offers of overseas work that require handing over passports. Genuine recruiters are registered; verify through official channels before sharing any documents.",
    summary: "Residents were cautioned about unverified overseas job offers near transport hubs that ask for passports.",
    category: "human-trafficking",
    area: "ernakulam-south",
    days: 9,
  },
  {
    key: "kaloor-bike",
    title: "Two-wheeler theft concern near the stadium on event days",
    description:
      "Several people mentioned that parked two-wheelers left without disc locks near the stadium on match days felt vulnerable. Use paid parking where available and add a second lock.",
    summary: "Concern about two-wheeler theft near the stadium on event days; extra locks and paid parking are advised.",
    category: "theft-robbery",
    area: "kaloor",
    days: 3,
    image: true,
  },
  {
    key: "kaloor-crowd",
    title: "Crowd safety reminder for match-day traffic",
    description:
      "Heavy crowds and traffic around the stadium junction after matches can be unsafe for pedestrians. Use designated crossings and keep children close.",
    summary: "Reminder about pedestrian safety in heavy post-match crowds at the stadium junction.",
    category: "traffic-safety",
    area: "kaloor",
    days: 15,
  },
  {
    key: "kaloor-substance",
    title: "Awareness on substance use near student hangouts",
    description:
      "Residents raised a general concern about substance use being discussed among students near late-night hangout spots. Local schools and parents are encouraged to use counselling resources and anti-drug awareness programmes.",
    summary: "General concern about substance use among students near late-night hangouts; counselling resources are encouraged.",
    category: "drug-trafficking",
    area: "kaloor",
    days: 20,
    hour: 23,
  },
  {
    key: "edappally-upi",
    title: "Fake UPI payment screenshots at small shops",
    description:
      "Shop owners have shared a pattern of customers showing edited payment screenshots instead of completed payments. Always confirm payment in your own UPI app before handing over goods.",
    summary: "Shop owners reported a pattern of fake UPI payment screenshots; merchants should confirm payments in their own app.",
    category: "cybercrime",
    area: "edappally",
    days: 5,
    image: true,
    byCitizen: true,
  },
  {
    key: "edappally-mall-parking",
    title: "Keep valuables out of sight in parked cars",
    description:
      "A concern was raised about bags left visible on car seats in large parking areas. Keep valuables in the boot or take them with you.",
    summary: "Residents advised keeping valuables out of sight in parked cars at large parking areas.",
    category: "theft-robbery",
    area: "edappally",
    days: 24,
  },
  {
    key: "kakkanad-otp",
    title: "OTP scam calls pretending to be courier services",
    description:
      "IT employees and hostel residents report calls claiming a parcel is held and asking for an OTP to release it. No genuine courier needs your OTP. Report such calls on 1930.",
    summary: "Residents reported courier-themed calls asking for OTPs; genuine couriers never ask for OTPs.",
    category: "cybercrime",
    area: "kakkanad",
    days: 1,
    byCitizen: true,
  },
  {
    key: "kakkanad-lighting",
    title: "Poorly lit stretch on the walk back from bus stops",
    description:
      "Late-shift workers mentioned a poorly lit stretch between bus stops and hostels that feels unsafe after 10 pm. Walking together and using cab sharing is suggested until lighting improves.",
    summary: "Late-shift workers flagged a poorly lit walking stretch after 10 pm; walking in groups is suggested.",
    category: "harassment",
    area: "kakkanad",
    days: 8,
    hour: 22,
    image: true,
  },
  {
    key: "aluva-river",
    title: "Riverside safety during high water levels",
    description:
      "With rising water levels, residents are reminded to stay away from slippery riverbanks and follow local advisories.",
    summary: "Reminder to avoid slippery riverbanks during high water levels and follow advisories.",
    category: "other",
    area: "aluva",
    days: 12,
  },
  {
    key: "fortkochi-tourist",
    title: "Tourists: beware of overpriced unofficial guides",
    description:
      "Visitors have mentioned being approached by unofficial guides who later demand large payments. Agree prices in advance and prefer registered tourism services.",
    summary: "Visitors reported pressure from unofficial guides demanding large payments; agree prices in advance.",
    category: "public-nuisance",
    area: "fort-kochi",
    days: 7,
    image: true,
  },
  {
    key: "mattancherry-bags",
    title: "Bag safety in crowded heritage streets",
    description:
      "Crowded narrow streets during tourist season can make bag snatching easier. Carry cross-body bags and keep them in front.",
    summary: "Reminder about bag safety in crowded heritage streets during tourist season.",
    category: "theft-robbery",
    area: "mattancherry",
    days: 18,
  },
  {
    key: "vyttila-hub",
    title: "Stay alert at the mobility hub late at night",
    description:
      "Travellers waiting for late buses mentioned feeling uneasy in less crowded corners of the hub. Wait near staffed counters and lit areas.",
    summary: "Travellers suggested waiting near staffed, lit areas of the mobility hub late at night.",
    category: "harassment",
    area: "vyttila",
    days: 10,
    hour: 23,
  },
  {
    key: "vyttila-signal",
    title: "Signal jumping at the junction — take care while crossing",
    description:
      "Pedestrians report vehicles frequently jumping signals at the junction. Cross only on the walk signal and stay visible.",
    summary: "Pedestrians reported frequent signal jumping at the junction; cross only on the walk signal.",
    category: "traffic-safety",
    area: "vyttila",
    days: 26,
  },
  {
    key: "marine-loan-app",
    title: "Instant loan app harassment awareness",
    description:
      "Young people shared that some instant loan apps misuse contact lists to pressure borrowers. Avoid unregistered apps and report harassment on 1930.",
    summary: "Awareness about instant loan apps misusing contacts to pressure borrowers; report harassment on 1930.",
    category: "cybercrime",
    area: "marine-drive",
    days: 13,
  },
  {
    key: "panampilly-walk",
    title: "Morning walkers: keep chains and phones secure",
    description:
      "Early-morning walkers mentioned concerns about two-wheeler riders slowing down near the walking avenue. Avoid wearing visible gold jewellery while walking.",
    summary: "Morning walkers raised concerns about chain snatching risk; avoid visible jewellery while walking.",
    category: "theft-robbery",
    area: "panampilly-nagar",
    days: 45,
    hour: 6,
  },
  {
    key: "tripunithura-festival",
    title: "Festival crowd safety and lost-child points",
    description:
      "During temple festival crowds, families are advised to agree on a meeting point and note the location of help desks.",
    summary: "Festival crowd tip: agree on a family meeting point and note help desk locations.",
    category: "other",
    area: "tripunithura",
    days: 70,
  },
];

/* Pending items for the moderation queue */
const PENDING = [
  {
    key: "pending-pii",
    title: "Man selling drugs near the private bus stand",
    description:
      "A man named Rajesh Kumar is definitely selling drugs near the private bus stand every evening. His phone number is 90000 00000 and he lives at House No. 12, Example Lane. Everyone should avoid him.",
    category: "drug-trafficking",
    area: "kaloor",
    days: 0.2,
    contact: "demo-contact@example.invalid",
  },
  {
    key: "pending-parcel",
    title: "Fake parcel delivery SMS asking for a small payment",
    description:
      "I received an SMS saying my parcel is on hold and asking me to pay a small redelivery fee through a link. The link looked suspicious. Sharing so others in the area are careful.",
    category: "cybercrime",
    area: "palarivattom",
    days: 0.5,
    byCitizen: true,
  },
  {
    key: "pending-marine",
    title: "Group making women uncomfortable on the walkway",
    description:
      "In the evenings a group of youngsters sits on the walkway benches and passes comments at women walking past. It makes the walkway feel unsafe after 8 pm.",
    category: "harassment",
    area: "marine-drive",
    days: 1,
  },
  {
    key: "pending-dup",
    title: "Phone snatching at MG Road bus stop",
    description:
      "Phones are being snatched at crowded MG Road bus stops in the evening rush by people on two-wheelers. Keep phones away from the road edge.",
    category: "theft-robbery",
    area: "mg-road",
    days: 0.1,
  },
];

/* ------------------------------------------------------------------ */
/* Demo images: abstract gradient + label, clearly not real photos.    */
/* ------------------------------------------------------------------ */
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const DEMO_DIR = path.join(UPLOAD_DIR, "demo");

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] ?? c);
}

async function makeDemoImage(file: string, colour: string, label: string, areaName: string) {
  if (existsSync(path.join(DEMO_DIR, file))) return;
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0b1f3a"/>
        <stop offset="100%" stop-color="${colour}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#g)"/>
    <circle cx="960" cy="200" r="260" fill="#ffffff" fill-opacity="0.06"/>
    <circle cx="180" cy="760" r="320" fill="#ffffff" fill-opacity="0.05"/>
    <text x="80" y="640" font-family="Arial, Helvetica, sans-serif" font-size="76" font-weight="700" fill="#ffffff">${escapeXml(label)}</text>
    <text x="80" y="720" font-family="Arial, Helvetica, sans-serif" font-size="44" fill="#ffffff" fill-opacity="0.85">${escapeXml(areaName)}, Kochi</text>
    <text x="80" y="820" font-family="Arial, Helvetica, sans-serif" font-size="30" fill="#ffffff" fill-opacity="0.6">Illustrative demo image · not a real photo</text>
  </svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 80 }).toFile(path.join(DEMO_DIR, file));
}

type CategoryMap = Map<string, { id: string; colour: string; name: string }>;
type AreaMap = Map<string, { id: string; lat: number; lng: number; name: string }>;

async function seedTips(categories: CategoryMap) {
  /* Safety tips: two per category + general tips */
  const TIPS: Record<string, [string, string][]> = {
    "drug-trafficking": [
      ["Talk early, talk often", "Open conversations with teenagers about peer pressure and substances reduce risk. Counselling support is available through school and district programmes."],
      ["Never carry unknown packages", "Do not agree to carry parcels or bags for strangers, even for payment. You may be held responsible for the contents."],
    ],
    "human-trafficking": [
      ["Verify job offers", "Check that overseas recruiters are registered with the official emigration authorities. Never hand over your passport to an agent."],
      ["Know the signs", "Someone who seems controlled by another person, lacks their own ID, or cannot move freely may need help. Call 112 instead of intervening yourself."],
    ],
    harassment: [
      ["Share your live location", "When travelling late, share your live location with a trusted contact and choose well-lit, busy routes."],
      ["Save helplines", "Save 112 and the women's helpline 1091 on speed dial. Many phones also support an SOS shortcut — set it up today."],
    ],
    cybercrime: [
      ["OTPs are private", "No bank, courier or police officer will ever ask for your OTP, UPI PIN or password."],
      ["Act fast after fraud", "Call 1930 or file at cybercrime.gov.in within the first hours — quick reporting improves the chance of freezing funds."],
    ],
    "theft-robbery": [
      ["Phones away from the kerb", "Hold phones on the side away from traffic and avoid using them at road edges."],
      ["Double-lock two-wheelers", "Use a disc lock in addition to the steering lock and park in lit, busy spots."],
    ],
    "public-nuisance": [
      ["Avoid confrontation", "Move away from aggressive or intoxicated groups and report to the local police station instead of engaging."],
      ["Agree prices up front", "For guides, autos and services, agree the price before starting to avoid disputes."],
    ],
    "traffic-safety": [
      ["Be visible at night", "Wear light-coloured clothing when walking at night and use pedestrian crossings."],
      ["Helmets save lives", "Always wear a properly fastened helmet, including pillion riders."],
    ],
    other: [
      ["Trust your instincts", "If a place or situation feels unsafe, leave and move to a public, staffed location."],
      ["Know your nearest help points", "Note police aid posts, hospitals and staffed counters near places you visit often."],
    ],
  };
  for (const [slug, tips] of Object.entries(TIPS)) {
    for (const [i, [title, body]] of tips.entries()) {
      await db.safetyTip.create({ data: { categoryId: categories.get(slug)!.id, title, body, sortOrder: i } });
    }
  }
  await db.safetyTip.createMany({
    data: [
      { title: "Emergencies: call 112", body: "112 connects to police, fire and ambulance anywhere in India. This platform is not a substitute for reporting to police.", sortOrder: 0 },
      { title: "Report facts, not names", body: "When sharing a concern, describe what you observed, where and when. Do not name or photograph private individuals.", sortOrder: 1 },
    ],
  });
}

function staffFromEnv() {
  return ([["ADMIN", "Administrator", "Moderator-1001"], ["POLICE", "Police liaison", "Liaison-2001"]] as const).map(([role, name, alias]) => {
    const email = process.env[`${role}_EMAIL`]?.trim().toLowerCase();
    const password = process.env[`${role}_PASSWORD`];
    if (!email || !password || password.length < 12) throw new Error(`Set ${role}_EMAIL and ${role}_PASSWORD (12 characters or more).`);
    return { role, name, alias, email, password };
  });
}

async function seedBase(): Promise<{ categories: CategoryMap; areas: AreaMap }> {
  /* Settings */
  await db.setting.create({
    data: { key: CONCERN_SETTINGS_KEY, value: JSON.stringify(DEFAULT_CONCERN_THRESHOLDS) },
  });

  /* Categories */
  const categories = new Map() as CategoryMap;
  for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
    const row = await db.category.create({ data: { ...c, sortOrder: i } });
    categories.set(c.slug, { id: row.id, colour: row.colour, name: row.name });
  }

  /* Areas */
  const areas = new Map() as AreaMap;
  for (const a of AREAS) {
    const row = await db.area.create({
      data: { name: a.name, slug: a.slug, latitude: a.lat, longitude: a.lng, radiusMeters: a.radius, description: a.description },
    });
    areas.set(a.slug, { id: row.id, lat: a.lat, lng: a.lng, name: a.name });
  }
  return { categories, areas };
}

async function live() {
  const staff = staffFromEnv();
  if ((await db.user.count()) + (await db.category.count()) + (await db.report.count()) > 0) throw new Error("This database already has data. Live seeding only fills an empty database.");
  const { categories } = await seedBase();
  await seedTips(categories);
  for (const { password, ...u } of staff) await db.user.create({ data: { ...u, passwordHash: await bcrypt.hash(password, BCRYPT_COST) } });
  await db.auditLog.create({ data: { actorId: null, action: "DATABASE_SEEDED", targetType: "SYSTEM", details: JSON.stringify({ mode: "live" }) } });
  console.log("Live seed complete:", { areas: await db.area.count(), categories: await db.category.count(), tips: await db.safetyTip.count(), staff: staff.length, posts: await db.report.count() });
}

async function main() {
  if (process.argv.includes("--live")) return live();
  if ((await db.user.count()) > 0 && process.env.SEED_RESET !== "yes") {
    throw new Error("This database already has users. Demo seeding would delete everything in it. Set SEED_RESET=yes only for a test database.");
  }
  console.log("Resetting tables…");
  // Order matters for foreign keys.
  await db.auditLog.deleteMany();
  await db.referral.deleteMany();
  await db.aiAnalysis.deleteMany();
  await db.reaction.deleteMany();
  await db.comment.deleteMany();
  await db.flag.deleteMany();
  await db.report.deleteMany();
  await db.alert.deleteMany();
  await db.safetyTip.deleteMany();
  await db.areaInsight.deleteMany();
  await db.area.deleteMany();
  await db.category.deleteMany();
  await db.session.deleteMany();
  await db.user.deleteMany();
  await db.setting.deleteMany();

  await mkdir(DEMO_DIR, { recursive: true });

  const { categories, areas } = await seedBase();

  /* Users */
  const users: Record<string, { id: string; alias: string }> = {};
  for (const u of DEMO_USERS) {
    const row = await db.user.create({
      data: { email: u.email, name: u.name, role: u.role, alias: u.alias, passwordHash: await bcrypt.hash(u.password, BCRYPT_COST) },
    });
    users[u.role] = { id: row.id, alias: row.alias };
  }
  const residents: { id: string; alias: string }[] = [];
  const unusable = await bcrypt.hash(`unusable-${Math.random()}-${Date.now()}`, 4);
  for (const [i, alias] of RESIDENT_ALIASES.entries()) {
    const row = await db.user.create({
      data: { email: `resident${i + 1}@demo.local`, name: `Demo Resident ${i + 1}`, role: "USER", alias, passwordHash: unusable, isActive: true },
    });
    residents.push({ id: row.id, alias: row.alias });
  }
  const citizen = users.USER;
  const admin = users.ADMIN;
  const police = users.POLICE;
  const allReactors = [citizen, ...residents];

  /* Published posts */
  const reportIds = new Map<string, string>();
  for (const p of PUBLISHED) {
    const cat = categories.get(p.category)!;
    const area = areas.get(p.area)!;
    let imagePath: string | null = null;
    if (p.image) {
      const file = `${p.key}.webp`;
      await makeDemoImage(file, cat.colour, cat.name, area.name);
      imagePath = `/uploads/demo/${file}`;
    }
    const author = p.byCitizen ? citizen : residents[Math.floor(rand() * residents.length)];
    const created = daysAgo(p.days + 0.3, p.hour ?? 18);
    const row = await db.report.create({
      data: {
        title: p.title,
        description: p.description,
        publishedSummary: p.summary,
        imagePath,
        status: "PUBLISHED",
        categoryId: cat.id,
        areaId: area.id,
        authorId: author.id,
        alias: author.alias,
        trackingCode: generateTrackingCode(),
        observedAt: daysAgo(p.days + 0.5, p.hour ?? 18),
        approxLat: area.lat,
        approxLng: area.lng,
        aiRiskLevel: "low",
        isDemo: true,
        createdAt: created,
        publishedAt: daysAgo(p.days, (p.hour ?? 18) + 1 > 23 ? 23 : (p.hour ?? 18) + 1),
      },
    });
    reportIds.set(p.key, row.id);

    // Reactions: each reactor maybe reacts once (one per user per post).
    for (const r of allReactors) {
      if (rand() < 0.55) {
        const type = REACTION_TYPES[Math.floor(rand() * REACTION_TYPES.length)];
        await db.reaction.create({ data: { reportId: row.id, userId: r.id, type } });
      }
    }
  }

  /* Comments */
  const COMMENTS: { post: string; by: number; body: string; status?: string }[] = [
    { post: "mg-phone", by: 0, body: "Thanks for the reminder — I now keep my phone in my bag until the bus arrives." },
    { post: "mg-phone", by: 1, body: "Good tip. Standing a step back from the road edge helps too." },
    { post: "kakkanad-otp", by: 2, body: "Got one of these calls last week. Hung up and blocked the number." },
    { post: "kakkanad-otp", by: 3, body: "Sharing this with my hostel group. Useful." },
    { post: "edappally-upi", by: 4, body: "Shop owners near us now check the payment app every time. Simple and effective." },
    { post: "kaloor-bike", by: 1, body: "The paid parking near the stadium is worth it on match days." },
    { post: "fortkochi-tourist", by: 2, body: "Registered tourism counters near the jetty can recommend licensed guides." },
    { post: "vyttila-hub", by: 3, body: "The waiting area near the enquiry counter is well lit and staffed till late." },
    { post: "south-job-offer", by: 0, body: "Always verify recruiters on the official emigration portal before sharing documents." },
    { post: "mg-harass", by: 4, body: "This comment was hidden by a moderator for including personal details.", status: "HIDDEN" },
  ];
  const commenters = [citizen, ...residents];
  for (const [i, c] of COMMENTS.entries()) {
    const author = commenters[c.by % commenters.length];
    await db.comment.create({
      data: {
        reportId: reportIds.get(c.post)!,
        authorId: author.id,
        alias: author.alias,
        body: c.body,
        status: c.status ?? "VISIBLE",
        aiRiskLevel: c.status === "HIDDEN" ? "medium" : "low",
        aiFlags: c.status === "HIDDEN" ? JSON.stringify([{ type: "personal_data", detail: "Comment contained identifying details" }]) : "[]",
        createdAt: new Date(now - (i + 1) * 3 * 60 * 60 * 1000),
      },
    });
  }

  /* Pending reports (moderation queue), each with local triage (FR-36/FR-38).
     The seed always uses the offline analysis so it is deterministic and
     never calls the network, even when ANTHROPIC_API_KEY is set. */
  const categoryList = DEFAULT_CATEGORIES.map((c) => ({ slug: c.slug, name: c.name }));
  for (const p of PENDING) {
    const cat = categories.get(p.category)!;
    const area = areas.get(p.area)!;
    const pendingReport = await db.report.create({
      data: {
        title: p.title,
        description: p.description,
        status: "PENDING",
        categoryId: cat.id,
        areaId: area.id,
        authorId: p.byCitizen ? citizen.id : null,
        alias: p.byCitizen ? citizen.alias : "Anonymous citizen",
        trackingCode: generateTrackingCode(),
        observedAt: daysAgo(p.days + 0.2),
        optionalContact: p.contact ?? null,
        approxLat: area.lat,
        approxLng: area.lng,
        isDemo: true,
        createdAt: daysAgo(p.days),
      },
    });
    const analysis = localAnalyzeReport({ title: p.title, description: p.description, areaName: area.name, categories: categoryList });
    const candidates = await db.report.findMany({
      where: {
        id: { not: pendingReport.id },
        areaId: area.id,
        categoryId: cat.id,
        status: { not: "REJECTED" },
        createdAt: { gte: new Date(pendingReport.createdAt.getTime() - DUPLICATE_WINDOW_DAYS * DAY) },
      },
      select: { id: true, title: true, description: true, status: true },
    });
    await db.aiAnalysis.create({
      data: {
        reportId: pendingReport.id,
        source: analysis.source,
        model: analysis.model,
        suggestedCategorySlug: analysis.suggestedCategorySlug,
        confidence: analysis.confidence,
        summary: analysis.summary,
        riskLevel: analysis.riskLevel,
        riskFlags: JSON.stringify(analysis.flags),
        duplicates: JSON.stringify(findDuplicates({ id: pendingReport.id, title: p.title, description: p.description }, candidates)),
      },
    });
    await db.report.update({ where: { id: pendingReport.id }, data: { aiRiskLevel: analysis.riskLevel } });
  }

  /* A rejected report by the demo citizen so /profile shows every status */
  const rejected = await db.report.create({
    data: {
      title: "Neighbour's visitors look suspicious",
      description: "There are always strangers visiting the house next to mine. I think they are up to something.",
      status: "REJECTED",
      rejectionReason: "Not published: the post targets a specific household without describing a public-safety concern. Please do not post about identifiable private homes.",
      categoryId: categories.get("other")!.id,
      areaId: areas.get("kadavanthra")!.id,
      authorId: citizen.id,
      alias: citizen.alias,
      trackingCode: generateTrackingCode(),
      approxLat: areas.get("kadavanthra")!.lat,
      approxLng: areas.get("kadavanthra")!.lng,
      isDemo: true,
      createdAt: daysAgo(14),
    },
  });

  /* Police referrals */
  const referred = [
    { key: "mg-substances", note: "Repeated community concern about late-night activity in side lanes. Forwarded for awareness; no individuals identified.", status: "UNDER_REVIEW", policeNote: "Noted for patrol planning in the area." },
    { key: "south-job-offer", note: "Pattern of unverified overseas job offers near transport hubs. Shared for preventive awareness.", status: "RECEIVED", policeNote: null },
  ];
  for (const r of referred) {
    const reportId = reportIds.get(r.key)!;
    await db.report.update({ where: { id: reportId }, data: { status: "REFERRED" } });
    const ref = await db.referral.create({
      data: { reportId, referredById: admin.id, note: r.note, policeStatus: r.status, policeNote: r.policeNote },
    });
    await db.auditLog.create({
      data: { actorId: admin.id, action: "REPORT_REFERRED", targetType: "REPORT", targetId: reportId, details: JSON.stringify({ referralId: ref.id, note: r.note }) },
    });
    if (r.policeNote) {
      await db.auditLog.create({
        data: { actorId: police.id, action: "REFERRAL_STATUS_UPDATED", targetType: "REFERRAL", targetId: ref.id, details: JSON.stringify({ policeStatus: r.status }) },
      });
    }
  }

  /* Alerts */
  const inDays = (d: number) => new Date(now + d * DAY);
  await db.alert.createMany({
    data: [
      {
        title: "Online fraud calls rising — never share OTPs",
        body: "Residents across Kochi report calls impersonating banks, couriers and police. No official will ask for your OTP or UPI PIN. Report fraud immediately on 1930.",
        severity: "WARNING",
        areaId: null,
        createdById: admin.id,
        startsAt: daysAgo(3),
        expiresAt: inDays(14),
      },
      {
        title: "Evening crowd advisory: MG Road bus stops",
        body: "Keep phones and bags secure while waiting at crowded bus stops during the 5–8 pm rush.",
        severity: "INFO",
        areaId: areas.get("mg-road")!.id,
        createdById: admin.id,
        startsAt: daysAgo(1),
        expiresAt: inDays(7),
      },
      {
        title: "Heavy rain: avoid riverbanks in Aluva",
        body: "Water levels are high. Stay away from riverbanks and follow official district advisories.",
        severity: "CRITICAL",
        areaId: areas.get("aluva")!.id,
        createdById: admin.id,
        startsAt: daysAgo(0.5),
        expiresAt: inDays(3),
      },
      {
        // Expired on purpose: verifies that expired alerts are hidden (AC-10).
        title: "Festival traffic diversions (expired)",
        body: "Traffic diversions were in place for the festival weekend.",
        severity: "INFO",
        areaId: areas.get("tripunithura")!.id,
        createdById: admin.id,
        startsAt: daysAgo(20),
        expiresAt: daysAgo(10),
      },
    ],
  });

  await seedTips(categories);

  await db.auditLog.create({
    data: { actorId: admin.id, action: "REPORT_REJECTED", targetType: "REPORT", targetId: rejected.id, details: JSON.stringify({ reason: "Targets a private household" }) },
  });
  await db.auditLog.create({
    data: { actorId: null, action: "DATABASE_SEEDED", targetType: "SYSTEM", details: JSON.stringify({ at: new Date().toISOString() }) },
  });

  const counts = {
    users: await db.user.count(),
    areas: await db.area.count(),
    categories: await db.category.count(),
    published: await db.report.count({ where: { status: { in: ["PUBLISHED", "REFERRED"] } } }),
    pending: await db.report.count({ where: { status: "PENDING" } }),
    comments: await db.comment.count(),
    reactions: await db.reaction.count(),
    alerts: await db.alert.count(),
    tips: await db.safetyTip.count(),
    referrals: await db.referral.count(),
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
