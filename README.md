# 100% Pokémon — Completionism Tracker

A personal, client-only web app for tracking a 100% Pokémon completionism challenge across every
generation. Live at **pkmn.omernaveed.dev** (Cloudflare Pages project `pkmn-omernaveed-dev`).

- **No backend, no database, no accounts.** All progress lives in each visitor's browser
  `localStorage`.
- The deployed site ships **no personal data**. Visitors start from a blank tracker (with an
  optional example template), while the owner loads their own data from a local backup file.

## Stack

- SvelteKit 3 + Svelte 5 (runes) with `@sveltejs/adapter-static`
- Tailwind CSS v4
- pnpm for dependencies
- Deployed to Cloudflare Pages (fully static, SPA fallback via `static/_redirects`)

## Getting started

```sh
pnpm install
pnpm dev             # http://localhost:5173
```

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Local dev server |
| `pnpm build` | Production build into `build/` |
| `pnpm preview` | Preview the production build |
| `pnpm check` | Svelte + TypeScript diagnostics |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm smoke` | End-to-end smoke test (Playwright + preview build) |
| `pnpm import:notes` | Parse `sample/` Apple Notes exports into `data-backup/gen1.json` |

## How data works

- Everything is stored under one `localStorage` key (`pkmn-tracker-data`) in the browser you use.
- **Export regularly** (Settings → Export backup). Clearing browser data, switching browsers or
  losing the device loses progress otherwise.
- Importing a backup replaces the current browser's data (with a confirmation step).
- `schemaVersion` is stored with the data so future format migrations can be applied.

### Pages

- `/` — dashboard: overall progress, playtime totals, up-next item, recent activity, onboarding
- `/gen/[id]` — generation overview: hardware, notes, references, game cards, calendar span
- `/gen/[id]/[gameId]` — game page: nested checklist, playtime milestones, memory gallery, references

### Generation dates

- Each generation can have a **start and end date** (edited in its form). The app shows the range
  and the wall-clock duration in days, so you can compare calendar time with dedicated playtime.
- Ongoing generations (no end date) show "Since …" and the days elapsed so far.
- Importing the Gen 1 notes seeds the span from the first and last changelog entries.

### Memories and icons

- Each game has a **memories** gallery: upload screenshots/photos with a caption and date, view
  them full-size, edit or delete them in edit mode, and reorder them with the arrow controls.
- Memories display in the order you arrange them (new images are appended), not by date.
- Images are resized to 1600px and stored as WebP in this browser's **IndexedDB** (localStorage is
  only used for the tracker JSON). Uploaded game icons are stored the same way.
- Every game's icon can be customised from its edit form: paste an image URL, enter a Pokédex
  number, or upload an image. Leave it blank to keep the automatic mascot sprite.
- Exported backups include all memory and icon images as base64, and importing restores them.
- `/changelog` — date-grouped journal; completed items are logged automatically
- `/about` — the personal challenge rules (markdown, stored with your data)

### Checklist semantics

- `todo`, `done`, `deferred` — deferred items are intentionally out of scope and are excluded from
  completion percentages.
- Groups roll up their leaves; completion counts **leaves only**.
- Ticking an item creates a changelog entry and records the date. Unticking removes the auto entry.
- Click a completed item's date (or the subtle calendar icon on undated completed items) to edit it;
  the linked auto changelog entry moves with it.
- Playtime can be logged per milestone (e.g. `53H 56M` cumulative); the game total uses the manual
  override or the latest milestone.

## Importing the existing Gen 1 notes

The importer reads the Apple Notes markdown exports in `sample/` (gitignored) and writes a tracker
backup. Attachments (guide PDFs, spreadsheet) are not embedded — they become **links**:

1. Upload your files to Google Drive and set sharing to “anyone with the link can view”.
2. Run `npm run import:notes` once to generate `data-backup/links.json` (a template listing every
   attachment).
3. Paste the Drive URLs into `data-backup/links.json` and run the importer again.
   Unmapped Nintendo Power / Stadium guides fall back to verified archive.org copies.
4. Load `data-backup/gen1.json` through the app: **Settings → Import backup** (or the onboarding
   import button).

Completion dates are reconstructed by fuzzy-matching changelog lines to checklist items; unmatched
lines remain freeform journal entries.

Both `sample/` and `data-backup/` are gitignored — they never ship.

## Deployment (Cloudflare Pages)

The app is a fully static build — `build/` is the output directory. The Pages project
`pkmn-omernaveed-dev` exists on the owner's Cloudflare account and is deployed automatically by
Forgejo Actions (`.forgejo/workflows/deploy.yml`) on every push to `main`:

- runner container `node:22-bookworm`
- `pnpm install --frozen-lockfile` → `pnpm check` → `pnpm test` → `pnpm build`
- `wrangler pages deploy build --project-name pkmn-omernaveed-dev --branch main`

The workflow reads the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
(already configured in Forgejo).

Manual deploys:

```sh
pnpm deploy   # build + upload build/ to Cloudflare Pages
```

Custom domain: `pkmn.omernaveed.dev` is attached to the project. The DNS record in the
`omernaveed.dev` zone must be:

- Type: `CNAME`
- Name: `pkmn`
- Target: `pkmn-omernaveed-dev.pages.dev`
- Proxy: enabled

`static/_redirects` rewrites all unknown routes to the app shell (SPA routing for `/gen/...` URLs).

Alternatively, deploy manually with Wrangler:

```sh
npm run build
npx wrangler pages deploy build --project-name pkmn-tracker
```

## Project layout

```
src/
  routes/                 # dashboard, generation, game, changelog, about
  lib/
    types.ts              # AppData schema
    data/                 # store (localStorage), completion math, validation, tree helpers
    components/           # checklist tree, pokéball progress, forms, modals, toasts
    ui/                   # classes, markdown, accents/sprites, state stores
scripts/
  import-notes.ts         # Apple Notes → backup JSON
  smoke.mjs               # Playwright end-to-end test
```
