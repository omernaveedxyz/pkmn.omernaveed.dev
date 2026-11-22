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
- **Export regularly** (Settings → Export backup, a `.zip` with images). Clearing browser data,
  switching browsers, or losing the device loses progress otherwise.
- A data-only JSON export is available for quick, small backups without images.
- Importing a backup replaces the current browser's data (with a confirmation step); both zip and
  legacy JSON backups are supported.
- **Open tabs stay in sync**: edits in one tab update every other open tab immediately through
  `localStorage` storage events (last write wins), including tracker data, exports and theme changes.
  No refresh is needed.
- **Theme defaults to your system preference**: the header theme button cycles through
  **Auto → Light → Dark**. Auto keeps following the OS setting and is represented by the absence of
  a stored value; only an explicit Light or Dark choice is saved.
- `schemaVersion` is stored with the data so future format migrations can be applied.

### Pages

- `/` — dashboard: overall progress, playtime totals, up-next item, recent activity, onboarding
- `/gen/[id]` — generation overview: hardware, notes, references, game cards, calendar span
- `/gen/[id]/[gameId]` — game page: nested checklist, playtime milestones, memory gallery, references
- `/gen/[id]/oak` — Professor Oak Challenge tracker: Oak sections and an Unown Dex tab
- `/gen/[id]/unown` — redirects to the Unown Dex tab on the Oak page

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
