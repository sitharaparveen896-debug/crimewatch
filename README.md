# CrimeWatch Kochi

A community safety-awareness platform for Kochi.

- Residents report concerns: suspected drug trafficking, human trafficking, harassment, cybercrime, theft, public nuisance, traffic safety and other issues.
- Moderators review every report, edit out identifying details, then publish it as an anonymous awareness post or refer it to police liaison.
- A safety map shades each neighbourhood by community concern, using reviewed reports only.

AI triage uses Claude when an API key is configured, with a built-in local rule-based fallback. It only advises: a person makes every publish, reject and refer decision.

> Not an emergency service. In an emergency call **112** (Women helpline 1091, Cybercrime 1930). Verify numbers for your deployment.

## Stack

| Part | Choice |
|---|---|
| App | Next.js 16.5 (App Router, Cache Components), React 19, TypeScript strict, Tailwind CSS 4 |
| Data | Prisma 6.19 + PostgreSQL (Supabase); report images in a private Supabase Storage bucket, or `public/uploads/` without one |
| Map | Leaflet + react-leaflet, OpenStreetMap tiles |
| AI | `@anthropic-ai/sdk`, model `claude-opus-5-5` (optional) · local fallback in `lib/ai/local.ts` |
| Other | zod 4 validation, bcrypt (cost 12) passwords, sharp image re-encoding, self-hosted font (Inter) |

Hosting: Vercel (functions in London, next to the database). The Claude API key is optional.

## Setup

Requires Node.js 20.9+ (tested with Node 26 on Windows 11).

```bash
npm install
npm run setup         # writes .env and .env.local with a random SESSION_SECRET
# fill in DATABASE_URL and DIRECT_URL in both files, then:
npm run db:migrate    # creates the tables
npm run db:seed       # demo data, for a test database
npm run dev       # http://localhost:3000
```

For production:

```bash
npm run build
npm start         # or: npm start -- -p 3100
```

`npm run db:seed` refuses to run on a database that already has users. For a real site use `npm run db:seed:live`: it fills an empty database with areas, categories, tips and staff accounts from `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `POLICE_EMAIL` and `POLICE_PASSWORD`, with no demo posts. `node scripts/setup-storage.mjs` creates the image bucket.

Other scripts: `npm run db:studio`, `npm run typecheck`, `npm run lint`.

On Windows, stop the dev server before `prisma generate`, because the running server locks the Prisma engine DLL.

### Environment variables

Secrets go only in `.env.local`, which is git-ignored. `.env.example` documents every name.

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL, transaction pooler (port 6543) with `?pgbouncer=true&connection_limit=5` |
| `DIRECT_URL` | yes | PostgreSQL, session pooler (port 5432), used by migrations |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | on Vercel | Private image storage |
| `SESSION_SECRET` | yes | Long random string; `npm run setup` generates it |
| `ANTHROPIC_API_KEY` | no | Enables Claude analysis. Without it, analysis is "Local analysis" |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-opus-5-5` |
| `CONTACT_EMAIL` | no | Shown on `/privacy` for data-deletion requests |
| `SHOW_DEMO_ACCOUNTS` | no | `true` shows the demo-login buttons |

### Demo accounts (`npm run db:seed` only, never on the live site)

| Email | Password | Role |
|---|---|---|
| citizen@demo.local | citizen123 | Citizen |
| admin@demo.local | admin123 | Admin / moderator |
| police@demo.local | police123 | Police viewer |

The seed creates:

- 16 Kochi areas and 8 categories;
- 20 reviewed demo posts with illustrative images (marked as demo content);
- pending reports, including one with a fake name, phone number and address to show flagging, and one near-duplicate;
- comments, reactions, alerts (one expired), safety tips and two police referrals.

**Never run the demo seed on a public site: these passwords are published here.**

## What's where

| Area | Pages | Who |
|---|---|---|
| Feed, posts | `/`, `/posts/[id]` | Public |
| Report, track | `/report`, `/track` (anonymous with tracking code; resubmit when changes are requested) | Public |
| Map, areas | `/map` (map + accessible list), `/areas/[slug]` | Public |
| Alerts, tips | `/alerts`, `/tips` | Public |
| Policies | `/about`, `/privacy`, `/terms` | Public |
| Account | `/login`, `/register`, `/profile` | Users |
| Admin | `/admin`, `/admin/queue`, `/admin/queue/[id]`, `/admin/flags`, `/admin/alerts`, `/admin/areas`, `/admin/categories`, `/admin/users`, `/admin/audit` | Admin |
| Police | `/police`, `/police/[id]` | Police (read-only + internal status) |

The APIs live under `app/api/`:

- public: `reports`, `areas`, `alerts`, `tips`, `categories`, `flags`;
- signed-in users: `auth/*`, `me`;
- admin: `admin/*`;
- police: `police/referrals`.

Role checks run in `proxy.ts` and again in each page and route. Writes require a same-origin request.

Key modules:

- `lib/admin/moderation.ts`: status workflow, publish blockers and the audit log.
- `lib/ai/`: Claude analysis, the local fallback and the publish check.
- `lib/concern.ts`: area concern levels.
- `lib/queries/`: all reads.
- `lib/uploads.ts`: image checks (type, magic bytes, size) and EXIF stripping.

## Privacy by design

- Public views show an alias only. Emails, contact details and IP addresses are never rendered publicly. Rate limiting stores a keyed hash, never the IP address.
- Reports store a chosen area, never a GPS position. The map shows area circles, never incident pins.
- Only report or comment text (plus category and area names) is sent to Claude. Names, emails, passwords, contact fields, tracking codes and images are never sent.
- Police viewers never see reporter identity. Publishing is blocked while personal data is still detected in the public text.
- Admins can delete a user's personal data. The moderation audit log is append-only.

## Testing

The smoke suites write test data, so run them on a **test database** with the demo seed, never on the live one. Rate-limit counters are in the `RateLimit` table; empty it between runs:

```bash
npm run build && npm start -- -p 3100
node scripts/smoke-auth.mjs http://localhost:3100
npx tsx scripts/smoke-feed.ts http://localhost:3100
npx tsx scripts/smoke-report.ts http://localhost:3100     # add --expect-fallback with an invalid API key
npx tsx scripts/smoke-map.ts http://localhost:3100
npx tsx scripts/smoke-admin.ts http://localhost:3100
npx tsx scripts/smoke-public.ts http://localhost:3100
```

Each suite cleans up the records it creates.

## Backup and restore

Data is two things: the PostgreSQL database and the `report-images` bucket. The Supabase free plan has no automatic backups, so export both regularly, for example with `pg_dump` on `DIRECT_URL`.

Every table has row-level security on with no policies, so Supabase's public REST API returns nothing. Keep that for new tables.

## Limitations

- Map tiles need internet access. When they fail, the map shows a notice, and the list view keeps working.
- Under Partial Prerendering, an unknown post or area renders "Page not found" with HTTP 200. The matching APIs return 404.
- Emergency numbers are those published for Kerala in 2026. Verify them at deployment.

