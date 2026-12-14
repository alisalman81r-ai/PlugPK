# plugpk — project overview

A map of the whole codebase: what it is, how it is put together, and how to run
it. It was written from the code itself; file paths are given so each statement
can be checked. For step-by-step setup and moving to other hosting, see
[README.md](README.md) and [docs/SETUP.md](docs/SETUP.md). For deploying, see
[docs/VERCEL.md](docs/VERCEL.md). [FEATURES.md](FEATURES.md) and
[DESIGN.md](DESIGN.md) describe the product and the design system.

---

## 1. What it is

plugpk is a platform for electric vehicles in Pakistan. It has:

- a charging-station map
- a route planner that adds charging stops
- a catalogue of electric and plug-in hybrid cars, with comparisons, a
  "what it costs to run" calculator and "where to buy" dealer lists
- an owners' community with clubs
- a directory of EV services and real brand dealerships
- a portal where charger hosts and businesses list themselves
- an operator (admin) portal

It is **one Next.js 14 (App Router) app** that serves both the pages and the
backend (server actions and API routes), written in TypeScript. It uses Prisma
on **PostgreSQL** and Tailwind CSS, with GSAP, Lenis and Framer Motion for
animation and MapLibre (or Google Maps) for the map.

| | |
| --- | --- |
| Node | 18.17+ (`docs/SETUP.md`); CI uses Node 22; verified here on Node 24.16 / npm 11.13 |
| Database | PostgreSQL. There is no SQLite fallback, on purpose |
| Package manager | npm (`package-lock.json`) |

---

## 2. Running it locally

### First time

```bash
npm install                 # postinstall runs `prisma generate`
cp .env.example .env        # then edit (see below)
npm run dev                 # http://localhost:3000
```

`npm run dev` first runs `scripts/dev-preflight.mjs`. It:

1. refuses to start if port 3000 is already in use, because two dev servers
   sharing `.next` corrupt each other;
2. stops if `DATABASE_URL` is missing or is not a `postgres://` or
   `postgresql://` URL;
3. if `DATABASE_URL` points at the local database (`127.0.0.1:55432`) and
   nothing is answering there, starts it in the background with
   `scripts/local-postgres.mjs` (log in `.localdb/server.log`);
4. runs `prisma migrate deploy` against the local database, so newly pulled
   migrations are applied.

`scripts/local-postgres.mjs` (`npm run db:local`) installs `embedded-postgres`
into `.localdb/`. It is kept out of `package.json` so Vercel does not download
it. On the first run it then:

- creates a **UTF8, locale C** cluster on port **55432** (user, password and
  database are all `plugpk`). Set `LOCAL_DB_PORT` in `.env` to use another
  port, so two copies of the project can run side by side; both scripts read
  it;
- applies every migration;
- imports `data/db-export/`.

On every start it sets the database timezone to UTC.

### Minimum `.env` for local development

```ini
DATABASE_URL="postgresql://plugpk:plugpk@127.0.0.1:55432/plugpk"
DIRECT_URL="postgresql://plugpk:plugpk@127.0.0.1:55432/plugpk"
SESSION_SECRET=<node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))">
```

The rest of `.env.example` can stay empty. Here is what each remaining variable
changes:

| Variable | If unset |
| --- | --- |
| `RESEND_API_KEY`, `MAIL_FROM` | **Sign-up and password reset refuse to run**, and codes are never printed to the console. An account that has not been verified cannot sign in. So no new account can sign in locally without a Resend key. |
| `ENABLE_ADMIN` | Anything other than exactly `true` makes every `/admin` URL a 404 (`src/middleware.ts`). Admin access also needs an account with `User.isAdmin`; grant it with `npx tsx scripts/promote-admin.ts you@example.com`. |
| `BLOB_READ_WRITE_TOKEN` / `BLOB_STORE_ID` | Uploads are written to `public/uploads/`. |
| `NEXT_PUBLIC_MAP_ENGINE=google` + `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | The map uses MapLibre with OpenFreeMap, which is the default (`src/components/map/MapView.tsx`). |
| `LISTING_FEE_PKR` | Defaults to 4999. |
| `PAYMENT_*` | No payment method is offered, so a partner listing cannot be submitted. |
| `OPENCHARGEMAP_API_KEY` | Only `scripts/import-stations.ts` reads it. |
| `ADMIN_PASSWORD` | Development only: used as the signing key when `SESSION_SECRET` is unset. |

`.env.example` does not list `NEXT_PUBLIC_MAP_ENGINE`, `BLOB_STORE_ID` or
`LOCAL_DB_PORT`, but the code reads all three. `.env.example` is also not in the
GitHub repository, because the `.env*` rule in `.gitignore` excludes it.

### Other commands

| Command | Purpose |
| --- | --- |
| `npm run build` / `npm start` | Production build and serve. The build needs a reachable database, because `/cars` and `/services` are prerendered from it. |
| `npm run type-check` / `npm run lint` | `tsc --noEmit` / ESLint |
| `npm run db:local` | Start (or create) the local Postgres in the foreground |
| `npm run db:seed` | Sample stations, services, community and clubs from `src/lib/mock-data.ts` (not cars) |
| `npx tsx scripts/seed-cars.ts` | The car catalogue from `src/data/cars.ts` |
| `npx tsx scripts/export-db.ts` / `import-db.ts` | Every table to and from `data/db-export/`. Import refuses to run on a database that already has rows. |
| `npx tsx scripts/verify-cars.ts` | Checks the catalogue logic end to end |
| `npx tsx scripts/apply-car-research.ts <file> [--apply]` | Applies a reviewed correction file from `data/research/` |
| `npx tsx scripts/import-curated-stations.ts` | Loads `data/stations.json` (researched stations); `--sql` prints the migration statements |
| `npx tsx scripts/import-dealers.ts` | Loads `data/dealers.json` (brand dealerships) |
| `npx tsx scripts/remove-sample-services.ts` | Removes seed services identified by a `.example` email or website |
| `npm run db:reset` | **Drops everything.** Use it on the local database only. |

---

## 3. Directory layout

| Path | Contents |
| --- | --- |
| `src/app/(main)/` | Public site |
| `src/app/(auth)/` | Login, sign-up, email verification, password reset |
| `src/app/onboarding/` | Car picker shown after sign-up |
| `src/app/business/` | Portal for charger hosts and service owners |
| `src/app/admin/(protected)/` | Operator portal |
| `src/app/api/` | Route handlers (see §4.5) |
| `src/components/<feature>/` | UI by feature: `admin`, `auth`, `business`, `cars`, `community`, `map`, `route`, `services`, `station`, … |
| `src/components/v2/` | Shared "landing-v2" building blocks (`ui.tsx`, `Reveal.tsx`), used by about 90 files |
| `src/components/home/` | Home page (`home/v2/`) and the Pakistan network map |
| `src/lib/db/` | Every Prisma query and server action (`*-queries.ts`, `*-actions.ts`) |
| `src/lib/` | Domain logic: charging time, route planning and corridors, range standards, on-road price, validation, auth |
| `src/data/` | Authored seed data: `cars.ts` (with sources), car features, on-road rates |
| `src/hooks/` | Client hooks (current user, stations, route planner, favourites, …) |
| `src/middleware.ts` | Only gates `/admin/*` on `ENABLE_ADMIN` |
| `prisma/` | `schema.prisma`, 37 migrations, `seed.ts` |
| `data/db-export/` | Table rows as JSON (manifest: 2,101 rows). `user`, `emailToken`, `meetingRequest`, `appEvent` and `rateLimit` hold personal data and are git-ignored; `import-db.ts` skips any file that is missing |
| `data/research/` | Reviewed car-data correction files |
| `data/stations.json`, `data/dealers.json`, `data/consumption-sources.json` | Source records (URLs and dates checked) for the researched stations, dealerships and consumption figures |
| `data/catalogue-images/`, `public/images/` | Car and site images, kept in Git |
| `scripts/` | Database tooling, seeds, verification, image and icon builders, screenshots (`shoot.mjs`) |
| `.github/workflows/ci.yml` | CI (see §6) |

---

## 4. How it works

### 4.1 Pages

- **Public:**
  - Home `/`
  - Map and stations: `/map`, `/station/[slug]`
  - Route planner: `/routes`
  - Cars: `/cars`, `/cars/[slug]`, `/cars/compare` (`/vehicles` redirects to `/cars`)
  - Tools: `/charging-calculator`, `/range-converter`
  - Services: `/services`, `/services/[category]`, `/services/[category]/[slug]`, `/services/list`
  - Community: `/community`, `/community/post/[slug]`, `/community/clubs`, `/community/clubs/[id]`, `/community/me`
  - Partners: `/partners` (`/for-businesses` redirects here)
  - Static pages: `/privacy`, `/terms`, `/credits`
- **Driver dashboard:** `/dashboard` plus `bookings`, `clubs`, `reviews`, `routes`, `saved`, `settings`, `vehicles`. Visitors who are not signed in are redirected to `/login`.
- **Business portal (`/business`):**
  - `signup`: list a charger
  - `application`: identity documents and payment
  - `dashboard`, `chargers`, `bookings`, `analytics`, `reviews`, `payouts`, `profile`, `services`
  - It opens for any account that owns a listing; there is no separate switch.
- **Admin portal (`/admin`):**
  - Stations, connectors, businesses, services and cars each have a list page, a create page and an edit page.
  - Also: bookings, reviews, community, meetings, members, activity (the audit log), settings, and the mobile app's users, events and releases.

### 4.2 Accounts and sessions

- **Cookie:** the session cookie is `plugpk_session`. It lasts 14 days and is signed
  with HMAC-SHA256 using `SESSION_SECRET` (`src/lib/user-auth.ts`). In production,
  if `SESSION_SECRET` is unset, no session can be created.
- **Session checks:** on every request `src/lib/db/session.ts` checks that the user
  still exists, that `sessionVersion` still matches, and that the email has been
  verified.
- **Passwords:** hashed with scrypt, a random salt and constant-time comparison
  (`src/lib/passwords.ts`).
- **Email verification:** sign-up and password reset send 6-digit codes through
  Resend (`src/lib/email.ts`, `src/lib/db/email-verification.ts`). Codes are
  stored only as HMACs. They expire after 10 minutes, allow at most 5 attempts,
  and can be resent after 60 seconds.
- **Admin access:** an admin is an ordinary account with `isAdmin = true`, which is
  read from the database again on every request
  (`src/app/admin/(protected)/layout.tsx`, `src/lib/db/admin-access.ts`). There
  is no shared admin password. Every admin change is written to `AdminAuditLog`.
- **Rate limits:** stored in the `RateLimit` table, in fixed windows, with IP
  addresses hashed (`src/lib/db/rate-limit.ts`). They apply to sign-in, sign-up,
  code entry, uploads, bookings, posts and similar actions.

### 4.3 Data model (`prisma/schema.prisma`)

`DATABASE_URL` carries every runtime query and is the pooled connection when
the database sits behind PgBouncer. A pooled URL must include `pgbouncer=true`.
`DIRECT_URL` is used only by migrations.

| Domain | Models |
| --- | --- |
| Stations | `Station`, `Connector`, `Review`, `SavedStation`, `SavedRoute`, `StationBookingSettings` |
| Cars | `Car` (now also `fuelConsumption` and `fuelConsumptionMax`, in L/100 km, for hybrids), `CarPriceHistory`, `CarChangeHistory`, `UserVehicle`, `Vehicle` (legacy) |
| Community | `CommunityPost`, `Comment`, `PostLike`, `Club`, `ClubMember`, `Membership` |
| Business | `Business`, `BusinessDailyStat`, `BusinessPhotoReport`, `EVService` (services and dealerships), `ListingApplication`, `ListingPayment`, `BusinessDocument`, `HostSettings`, `PayoutAccount`, `ChargerBooking`, `MeetingRequest` |
| Users | `User`, `EmailToken`, `RateLimit`, `AdminAuditLog` |
| Mobile app | `AppEvent`, `AppRelease` |
| Crawl staging (nothing reads these any more) | `CarSource`, `CarSourceRecord`, `CrawlRun`, `CarFieldChange`, `CarImageCandidate`, `CarCandidate`, `CrawlLogEntry` |

### 4.4 Files

- **Public images**, such as charger photos, avatars and car photos, are
  re-encoded to WebP with a 4 MB limit (`src/lib/db/upload-store.ts`). They are
  stored in Vercel Blob when a token is set, and otherwise in `public/uploads/`.
  On Vercel without Blob, uploads fail instead of writing to disk.
- **Private documents** are CNIC scans, payout QR codes and booking receipts. They
  are stored as bytes in Postgres (`src/lib/db/document-store.ts`) and served only
  through `/api/business-documents/[id]`, `/api/payout-qr/[id]` and
  `/api/booking-receipts/[id]`. Anyone without access gets a 404.

### 4.5 API routes

| Route | Purpose |
| --- | --- |
| `/api/me` | The signed-in user, for the navbar |
| `/api/community/me` | The user's community counts |
| `/api/admin/signout` | POST: clears the session |
| `/api/businesses` | Approved businesses in Station form. A comment in the code says the map no longer uses it. |
| `/api/app/session`, `/sync`, `/feed` | Used by the mobile-app prototype served from `/app-prototype` on the same domain. It shares the `plugpk_session` cookie. POST requests must come from the same origin. |

### 4.6 Project rules (from README)

- **Nothing is invented.** A figure that no source supplied is stored as `null`.
  A price that is not from a dealer list carries `(indicative)` in the string
  itself.
- **Crawled data does not go straight into `Car`.** It reaches `Car` only through
  the reviewed `data/research/` files and `apply-car-research.ts`.

---

## 5. Configuration notes

`next.config.mjs` does the following:

- `NEXT_DIST_DIR` can override the build directory, so a second dev server can
  run safely.
- Server actions accept request bodies up to 4.5 MB.
- It sends strict security headers (no framing, `nosniff`, a Permissions-Policy),
  and `noindex` on `/admin`.
- Images are WebP only, and the Vercel Blob host is allowed.

---

## 6. CI and deploy

**CI** (`.github/workflows/ci.yml`) runs on pushes to `main` and on pull
requests. It uses a Postgres 16 service and Node 22, and runs these steps:

1. `npm ci`
2. `prisma validate`
3. `prisma migrate deploy`
4. `import-db.ts`
5. `type-check`
6. `lint`
7. `build`

**Deploy:** `npm run build` first runs `scripts/deploy-migrate.mjs`. It runs
migrations only on a Vercel **production** build that has `DIRECT_URL` set. If
a migration fails, the build fails. See [docs/VERCEL.md](docs/VERCEL.md).

---

## 7. Verified state

### 2026-11-09: station-by-station recheck, 41 stations added, "coming soon" status

Every station was rechecked city by city (Islamabad, Lahore, Karachi, Rawalpindi
and Faisalabad, the M-1, M-2, M-4, M-5 and M-9 motorways, Sindh and South
Punjab, North and Central Punjab and KP). Each field was compared across
paknev.com (visits and calls), chargepk.com, SaraiCharge, Open Charge Map and
OpenStreetMap. A country-wide sweep then looked for listings within 300 m of no
station on the map.

| | Before (6 Nov) | After |
| --- | --- | --- |
| Stations | 70 | **111** (42 places; 3 coming soon, 1 offline) |
| With phone | 3 | 103 (93%) |
| With hours | 0 | 94 (85%) |
| With amenities | 0 | 88 (79%) |
| With website | 0 | 55 (50%) |
| All ports known | 41 | 87 (78%) |

**Rules followed.**

- **Port counts.** These follow paknev.com's visits and calls. Open Charge
  Map's "bays" count charging units, and a dual-gun unit is one bay but two
  ports.
- **Disputed values.** Where sources disagree and no visit settles it, the
  stored value is kept or set to "not stated", and the description quotes each
  source with its date.
- **Motorway sides.** These were settled from where OpenStreetMap maps each
  service-area complex. OpenStreetMap names complexes North or South by their
  position on the map, not by direction of travel.
- **Not added.** A listing was not added if it is private or for members only,
  if it rests on a single source the user did not approve, if its pins disagree
  by kilometres, or if no source names its plug.
- **Page addresses.** The id and slug of a station never change, so its page
  address stays the same.

**Where it lives.** There are eight migrations, `20261109130000_*` to
`20261109200000_*`. They were generated by per-city scripts from
`data/stations.json`, which records per field where each value came from.

- Every UPDATE matches the value that was found wrong.
- The new stations are inserted only into a database that already holds the
  catalogue.
- Each migration was run twice; the second run changed 0 rows.
- After each batch, a fresh-install test (all migrations plus `import-db`)
  produced the expected counts. The final run gave 111 stations and 142
  connectors.

**New status: `coming-soon`.** It marks a charger that has been announced but
is not open yet. The logic is in `src/lib/station-status.ts`.

- **Where it shows.** Station pages show a "Coming soon · not open yet" badge;
  the map list, map preview and related-station cards show a "Coming soon"
  label.
- **Admin.** The admin has the option in the status dropdown and the stations
  filter, plus a badge.
- **Route planner.** It now never plans a stop at a `coming-soon` or `offline`
  station (`useRoutePlanner`).
- **Checks.** `type-check`, `lint` and a production build (564 pages) pass.

### 2026-11-09: station details filled from public directories

**What was filled.** For the 70 researched stations, empty fields were filled
from these sources:

- **Directory listings**: paknev.com and chargepk.com. A listing was matched to
  a station by distance, name and carriageway (on motorways, "Towards
  Islamabad" was checked against "Islamabad-bound").
- **OpenStreetMap**: features within 100 m (motorways) or 150 m of the pin, for
  amenities.
- **Operators' own websites**: each one was fetched to confirm it.

| Field | Before | After |
| --- | --- | --- |
| Phone | 3 | 68 |
| Hours | 0 | 68 |
| Amenities | 0 | 58 |
| Website | 0 | 41 |
| Stations with all ports known | 41 | 57 |

Values set:

- **Operator**: 8 stations.
- **Venue type**: 2 stations.
- **Status**: one station that paknev.com reports out of service is now
  `offline`.

Each description gained a dated "Details added 9 November 2026" paragraph. It
gives the price, the operator's notes, the date and method of paknev.com's
last verification, and any other phone numbers.

**Where it lives.**

- **`data/stations.json`**: the values, with `detailSources` naming the source
  of each field.
- **Migration `20261109120000_station_details_from_directories`**: 339
  statements. Each fills an empty value only. Running it again changes 0 rows.
- **`data/db-export/station.json` and `connector.json`**: patched for fresh
  setups.
- **`scripts/import-curated-stations.ts`**: now reads, writes and validates
  `operatingHours`, `amenities` and `status`.

**Checks.**

- A fresh database (all migrations plus `import-db`) returns the new values.
- Station pages show the `tel:` link, the website, the hours, the amenity
  cards and the new paragraph.

**Not filled, because no source gave them.**

| Field | Stations |
| --- | --- |
| Website | 29 |
| Some connectors' ports | 13 |
| Some connectors' kW | 9 |
| Amenities | 12 |
| Operator | 3 |
| Phone | 2 |
| Hours | 2 |

- `status` stays `unknown` wherever nothing reports live state.
- `isVerified` stays false, because no operator has confirmed a station to
  plugpk.
- Where the sources disagree with the stored kW or with each other, the
  existing value was kept.

**Line endings (from upstream).** On a Windows checkout, Git converts `.sql`
files to CRLF. The local database's station descriptions from the upstream
migration therefore contain `\r\n`. The new migration writes its newlines with
`chr(10)`, so it is not affected. Adding `*.sql text eol=lf` to
`.gitattributes` upstream would prevent this.

### 2026-11-07: updated to GitHub `alisalman81r-ai/PlugPK-main` @ `74ed340`

The commit is titled "Add 70 researched charging stations, dealers, running
costs and UI fixes".

**How the update was applied.** The repository was cloned to a separate folder
and compared with this folder, ignoring line-ending differences.

- Only the files that really differed were copied in: 53 changed and 22 new
  (including 8 migrations).
- Nothing was deleted. Files kept here that are not in the repository are
  `.env`, `.env.example`, the 5 git-ignored personal-data exports and this
  file.
- `package.json` and `package-lock.json` did not change, so no reinstall was
  needed.

**Backup.** Before the update, the local database (`.localdb/data`) and every
overwritten file were copied to `../plug-pk-backup-2026-11-07/`.

**Database.** `prisma generate` was run, then `prisma migrate deploy` applied
the 8 new migrations. All 28 are now applied.

| Table | Before | After |
| --- | --- | --- |
| Station | 6 | 70 |
| Connector | 14 | 90 |
| Review | 23 | 0 |
| EVService | 12 | 295 |

The sample stations, their invented reviews and the `.example` sample services
were removed by the upstream migrations. Users (2), cars (107), posts and clubs
are unchanged. Every table now matches the new export manifest except
`AdminAuditLog` and `AppEvent`, which are activity logs local to each machine.

**Checks.**

- `type-check`, `lint` and `next build` (built into `.next-verify`, which was
  then removed) all pass.
- On the dev server, all 24 routes tested return 200, including
  `/station/<new station>`, `/services/dealership`, a dealer page and
  `/cars/compare`. The exceptions are expected: `/admin` returns 404 and
  `/dashboard` redirects to login (307).
- A removed sample station URL now returns 404.
- Car pages render "Running cost" and "Where to buy".
- `/cars/haval-h6-hev` shows "Fuel consumption 5.2–5.8 L/100 km", which comes
  from the new columns.

### 2026-11-06: first local run

- `type-check` and `lint` passed. All 20 migrations at that time were applied,
  and the main routes returned 200.
- The first page compiled in about 30 s in development; later pages took 3–6 s.

**What still needs your own accounts or keys:** creating a new account
(`RESEND_API_KEY` and `MAIL_FROM`), the admin portal (`ENABLE_ADMIN=true` plus
`promote-admin.ts` on a verified account), and partner listing payments
(`PAYMENT_*`).
