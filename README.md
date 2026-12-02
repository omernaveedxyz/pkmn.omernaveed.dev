# 100% Pokémon — Completionism Tracker

A personal, client-only web app for tracking a 100% Pokémon completionism challenge across every
generation. Live at **pkmn.omernaveed.dev** (Cloudflare Pages project `pkmn-omernaveed-dev`).

- **No account or self-managed backend.** Tracker data lives in each visitor's browser
  `localStorage`/IndexedDB. Optional cross-device sync uses a small serverless Cloudflare Pages
  Function and a KV namespace, with end-to-end encryption.
- The deployed site ships **no personal data**. Visitors start from a blank tracker (with an
  optional example template), while the owner loads their own data from a local backup file.

## Stack

- SvelteKit 3 + Svelte 5 (runes) with `@sveltejs/adapter-static`
- Tailwind CSS v4
- Automerge CRDT for offline-first sync
- Cloudflare Pages Functions + Workers KV for the optional sync transport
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
| `pnpm smoke:sync` | Two-device sync smoke test (needs `pnpm build`; set `SYNC_BASE_URL` for a deployed instance) |
| `pnpm deploy:sync-worker` | Deploy the realtime Durable Object Worker |
| `pnpm import:notes` | Parse `sample/` Apple Notes exports into `data-backup/gen1.json` |
| `pnpm build:team-data` | Regenerate the bundled team-builder data from `@pkmn/dex`/`@pkmn/data` |

## How data works

- Tracker data is stored in the browser you use: an Automerge CRDT document in IndexedDB with a
  JSON cache in `localStorage` (`pkmn-tracker-data`). Memory images live in IndexedDB. Automerge
  reconciliation, encoding and IndexedDB writes run in a Web Worker, so large trackers stay
  responsive while editing.
- **Export regularly** (Settings → Export backup, a `.zip` with images). Clearing browser data,
  switching browsers, or losing the device loses progress otherwise.
- A data-only JSON export is available for quick, small backups without images.
- Importing a backup replaces the current browser's data (with a confirmation step); both zip and
  legacy JSON backups are supported.
- **Open tabs stay in sync**: edits in one tab update every other open tab immediately through a
  `BroadcastChannel` carrying the CRDT document, including tracker data, exports and theme changes.
  No refresh is needed.
- **Theme defaults to your system preference**: the header theme button cycles through
  **Auto → Light → Dark**. Auto keeps following the OS setting and is represented by the absence of
  a stored value; only an explicit Light or Dark choice is saved.
- `schemaVersion` is stored with the data so future format migrations can be applied.

## Cross-device sync

Sync is optional and off by default. It is designed to be local-first: the app still works fully
offline, and the cloud only stores encrypted data.

- **CRDT:** tracker state is an Automerge document stored in IndexedDB, so concurrent offline edits
  from multiple devices merge instead of overwriting each other. The document lives in a Web
  Worker, keeping reconciliation and encoding off the interface thread.
- **Realtime delivery:** each sync group is a SQLite-backed Durable Object. It stores the encrypted
  manifest, document and images, keeps a WebSocket open per device, and fans out encrypted updates
  immediately. Polling every 30 seconds remains as a fallback when a socket drops.
- **End-to-end encryption:** the tracker document and each memory image are encrypted with a
  shared AES-GCM group key. The group key is wrapped separately for each approved device using
  ECDH, and never leaves the paired devices.
- **Pairing:** in Settings → Sync, set up sync on the first device, then scan the QR code or copy
  the pairing link. Pairing codes expire after 10 minutes and can be rotated without removing
  existing devices. A new device appears as pending until an already-synced device approves it.
- **Devices:** Settings lists every synced device with its last-seen time. Any approved device can
  approve new devices or remove existing ones. Removing a device blocks future cloud access; its
  local copy stays on that device.
- **Images:** memory and game-icon images sync as separate encrypted blobs, keyed by image id. A
  device only downloads images it does not already have.
- **Limits:** pairing a device that already contains local tracker data prompts first and replaces
  that local copy with the synced one. Scalar field conflicts still resolve to one value; CRDT
  containers merge changes without whole-document overwrites.

### Sync infrastructure

- `functions/sync/[[path]].js` — same-origin proxy to the group's Durable Object (Pages Function)
- `sync-worker/` — sync API, SQLite storage and realtime fan-out (Durable Object Worker)
- `wrangler.toml` — `SYNC_ROOMS` binding (Pages has no KV binding)
- `src/lib/sync/` — Automerge document bridge and worker, crypto, API client, sync manager, local state
- `src/lib/components/SyncSettings.svelte` — pairing/approval/device UI

Deploy the Worker before Pages (`pnpm deploy:sync-worker`, or the CI workflow does both). The
realtime Worker runs on Cloudflare's Durable Objects free tier, whose daily allowances (100,000
requests, 100,000 SQLite rows written, 5 GB storage) are far above what a personal tracker uses.
The API stores only encrypted documents and images plus device public keys and pairing metadata.

For local end-to-end testing run `pnpm build && pnpm smoke:sync`; it starts the sync Worker and
Pages dev server, then cleans up its test group through the signed `delete-group` route.

Sync does not use Workers KV. The earlier KV namespace was migrated into each group's Durable
Object and has been deleted.

### Pages

- `/` — dashboard: overall progress, playtime totals, up-next item, recent activity, onboarding
- `/gen/[id]` — generation overview: hardware, notes, references, game cards, calendar span
- `/gen/[id]/[gameId]` — game page: nested checklist, playtime milestones, memory gallery, references, assigned teams
- `/gen/[id]/oak` — Professor Oak Challenge tracker: Oak sections and an Unown Dex tab
- `/gen/[id]/unown` — redirects to the Unown Dex tab on the Oak page
- `/teams` — optional team builder: saved teams, generation picker, Showdown import/export
- `/teams/[teamId]` — one team: six slots with stats, abilities, moves, items, coverage charts

### Generation dates

- Each generation can have a **start and end date** (edited in its form). The app shows the range
  and the wall-clock duration in days, so you can compare calendar time with dedicated playtime.
- Ongoing generations (no end date) show "Since …" and the days elapsed so far.
- Importing the Gen 1 notes seeds the span from the first and last changelog entries.

### Checklist

- Each game has a nested checklist. Ticking an item logs it to the changelog automatically, and
  completed leaves accept a completion date and playtime milestone.
- Edit mode adds nested items, edits/deletes them, marks items deferred, and moves them with the
  arrow buttons.
- Drag the grip beside an item to reorder it quickly within its own level. Dragging a parent moves
  its whole subtree; drops onto a different nesting level are ignored so the hierarchy stays intact.

### Professor Oak Challenge

- Each generation can enable its own Oak tracker from the generation page card ("Set up") or the
  page at `/gen/[id]/oak`. Enabling offers a section template (`Pre-Badge 1…N` by badge count +
  `Pre-Elite Four` + `Post-Game`) or a blank start; sections are renamable and reorderable.
- Add Pokémon to a section with the searchable picker (bundled national-dex names, sprites from
  the PokeAPI CDN) or by pasting a list of names/dex numbers. Pokémon already tracked anywhere in
  the generation are grayed out and unselectable in the picker, and skipped on paste; unknown names
  become custom entries with a Poké Ball placeholder.
- Click a tile to toggle `caught`; use the hover arrow to flag `needs evolution` (amber). Edit mode
  assigns one or more games per entry (the tile badge opens a game-availability picker), or
  bulk-selects tiles by clicking or **dragging across them** to add a game to all of them or remove
  them at once. New entries start as **Any game**; clearing every game (or `Any game` in bulk)
  resets it. Selected games display alphabetically on the tile.
  Renaming/reordering/deleting sections and removing entries happen in edit mode.
- Hover a tile and use the **link icon** to open that Pokémon's generation-specific Serebii Pokédex
  page (for example, Noctowl in Generation 2 links to `serebii.net/pokedex-gs/164.shtml`). Custom
  entries (dex 0) have no Serebii link.
- Pokémon display in national dex order regardless of paste order; custom entries (dex 0) appear
  last, sorted by name. Per-game counts in the header can overlap, since a Pokémon may be available
  in several games.
- Oak progress bars are traffic-light coloured: red up to 50%, yellow above 50%, green at 100%.
- Completing every entry in a section writes a changelog entry
  ("Completed Pre-Badge 2 of the Professor Oak Challenge in Generation 1"); un-completing a section
  removes it. Oak progress is tracked separately from the main checklist percentage.
- **Optional Unown Dex**: a tab at the top of the Professor Oak Challenge page, with its own tracker
  independent of the Oak sections. It starts with one editable stage; add, rename, reorder or delete
  as many stages as you need — titles and stage counts are entirely up to you. Open **Add Unown** to
  pick individual forms from all 28 (A–Z, ! and ?) or select every available form at once. Only the
  forms you assign count toward that stage's progress, a form can belong to only one stage, and
  completing a stage logs its own changelog entry. Unown form sprites come from the PokeAPI CDN;
  missing images fall back to the form's letter.
- The dex dataset is generated by `node scripts/build-pokedex.mjs` into
  `src/lib/data/pokedex.json` (committed; no network calls at runtime).

### Team builder (optional)

- A team is six Pokémon built for one game generation (1–9). Teams are saved with a title and
  optional notes, are independent of the tracking checklists, and can be assigned to one or more
  games. Assigned teams appear as a card on the game page.
- **Generation-accurate data** comes from a bundled dataset generated from the Pokémon Showdown
  data layer (`@pkmn/dex` + `@pkmn/data`, dev-only) by `pnpm build:team-data`. That covers per-gen
  base stats (Gen 1 shows a single Special stat), types (e.g. Magnemite's Steel typing from Gen 2,
  Fairy from Gen 6), abilities (including hidden abilities from Gen 5), held items,
  per-gen move stats, type charts and learnsets. The JSON files in `src/lib/data/team/` are
  committed; the app makes no data API calls at runtime.
- **Availability:** Gens 1–7 use their national dex; Gen 8 and Gen 9 use the Sword/Shield and
  Scarlet/Violet rosters (DLC included). Non-cosmetic formes are selectable; Megas, Primal, Gmax,
  Totem and purely cosmetic formes are excluded.
- **Options are restricted per generation:** abilities, held items and the four move slots only
  offer what that Pokémon can actually have in the chosen generation (moves are checked against
  its learnset and the generation's move list).
- **Sprites** use Pokémon Showdown's CDN: in-game sprites for Gens 1–5, 3DS-era renders for Gens 6–7
  and HOME renders for Gens 8–9. Each slot links to its generation-specific Serebii Pokédex page,
  and every move links to its generation's Serebii Attackdex page.
- **Coverage:** the team page shows a defensive chart (weak/resist/immune members per attacking
  type) and an offensive chart (which defending types the team's damaging moves hit super
  effectively), plus warnings for shared weaknesses and uncovered types. Clicking any chart cell
  drills down into the exact Pokémon and multipliers (defence) or moves and matchups (offence).
- **Pokémon Showdown import/export:** paste a Showdown team to fill the slots (illegal species,
  items and moves are skipped with a note), or copy the team back out in the same format.
- Teams live in the same Automerge document as the tracker, so backups and cross-device sync
  include them automatically (schema version 5).

### Memories and icons

- Each game has a **memories** gallery: upload screenshots/photos with a caption and date, view
  them full-size, browse between them with the arrow keys (or the on-screen chevrons, which stop at
  the first/last image instead of wrapping), and edit, delete, or reorder them with the arrow
  controls. Navigation swaps images without a blank flash.
- Memories display in the order you arrange them (new images are appended), not by date.
- Images are resized to 1280px and stored as WebP in this browser's **IndexedDB** (localStorage is
  only used for the tracker JSON). Uploaded game icons are stored the same way.
- **Private browsing windows do not keep data**: Safari blocks image storage there entirely and every
  browser erases the tracker when the private window closes. Use a normal window for real tracking;
  images imported in a private window are kept in memory for that session only.
- Every game's icon can be customised from its edit form: paste an image URL, enter a Pokédex
  number, or upload an image. Leave it blank to keep the automatic mascot sprite.
- Full backups are `.zip` archives with the tracker JSON plus image files (no base64 expansion);
  importing restores both. `Settings → Optimize stored images` re-encodes existing images to shrink
  storage and future backups.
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
  routes/                 # dashboard, generation, game, teams, changelog, about
  lib/
    types.ts              # AppData schema
    data/                 # store (localStorage), completion math, validation, tree helpers
    data/team/            # generated team-builder dataset (species, moves, items, types, learnsets)
    components/           # checklist tree, pokéball progress, forms, team builder, modals, toasts
    ui/                   # classes, markdown, accents/sprites, state stores
scripts/
  build-team-data.ts      # regenerate src/lib/data/team/*.json from @pkmn/dex + @pkmn/data
  import-notes.ts         # Apple Notes → backup JSON
  smoke.mjs               # Playwright end-to-end test
```
