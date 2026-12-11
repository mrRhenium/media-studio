# MediaStudio

Cut, arrange and merge audio (music, voice notes, ringtones) in the browser. Phones first. Nothing is uploaded: all processing and storage happen on the user's device.

**Stack:** Next.js 16 (App Router), TypeScript, Ant Design 6, Tailwind v4 (theme + utilities only), dark/light theme, installable PWA. No API routes and no environment variables.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Deploy to Vercel as-is (no settings needed). Install and offline use need HTTPS (Vercel provides it) or `localhost`. The service worker is registered in production builds only.

## Placeholders to replace

- Name, tagline, "Powered by" line: `src/constants/app.ts`
- Brand color: the `--brand` line at the top of `src/app/globals.css`. Change it there and the whole app follows (Tailwind classes `bg-brand`, `text-brand-text`, the waveform, and the Ant Design theme).
- Logo: replace `public/assets/new_logo.png`, then run `node scripts/generate-icons.cjs` (rebuilds `public/icons/*.png`, `src/app/icon.png`, `src/app/apple-icon.png`)

## How it works

- **Storage (IndexedDB, `src/lib/storage/`)**: `projects` (clip order, cut points, volume, fades), `files` (one small record per audio file), `blobs` (the original audio bytes), `peaks` (waveform summary), `categories` (groups the user makes; added in database version 2, older databases upgrade on open). A project points to its category with `categoryId`. Edits are saved as instructions; originals are never changed.
- **File store is swappable**: all audio bytes go through `file-store.ts` (`BlobStore`), every file has a `storage` marker (`"idb"`). OPFS can be added later by implementing `BlobStore`, registering it, and switching `DEFAULT_STORAGE`; old files keep reading from IndexedDB.
- **Home page**: sticky New project button and search, a filter drawer (created date, category), and a ⋮ menu per project (Rename, Move to category, Delete). Filter logic is in `src/lib/projects/filters.ts`.
- **More page (`/more`, was Settings)**: App Theme, Categories (add, rename, delete) and the Recycle Bin.
- **Recycle Bin (a popup on the More page)**: deleting a project or a category from the app only sets `deletedAt` (the audio stays stored), so it can be restored. Items older than 7 days are removed by `purgeExpired()` (start-up check and every time the bin page opens). Logic lives in `src/lib/storage/bin.ts`; "Empty bin" and "Delete forever" remove for good. The editor's "Yes, remove my project" after a download still deletes straight away, because its purpose is freeing space. Add a new item in `src/components/more/MoreContent.tsx`. `/settings` redirects here.
- **Start-up check (`maintenance.ts`)**: finishes interrupted deletes, removes orphaned audio, flags projects with missing audio as damaged.
- **Autosave (`useProjectDoc.ts`)**: 0.5 s after a change, and when the app goes to the background or closes.
- **Space guard (`space.ts`)**: before saving a file, compares its size (plus a margin) with the browser's free-space estimate; a failed write with a quota error is handled the same way. The low-space popup lists other projects to finish or delete.
- **Export (`render.ts`)**: one clip is decoded at a time and turned into the file in ~30 s pieces. MP3 is encoded in a Web Worker (`src/workers/mp3.worker.ts`, lamejs). WAV is written directly.
- **After export**: "Did it download?" popup. Yes deletes the project; No (or closing the popup) keeps it. If the app is closed with the popup open, it asks again when the project is next opened.
- **Limits (`src/constants/limits.ts`)**: per-clip and total length caps (tighter on phones), WAV capped lower than MP3. A decoded minute of stereo audio is about 21 MB of memory. Tune after testing on real phones.

## When to consider OPFS

Crashes or "out of memory" with large files (especially iPhone Safari), projects regularly above ~200–300 MB, slow project opening, or a wish to raise the length limits.

## Stages

1. (done) Setup, theme, PWA, storage, autosave, project list, add files, waveforms, trim, reorder, duplicate/remove, merge, export WAV/MP3, finish and low-space popups.
2. (done) Per-clip volume and fade in/out controls, undo/redo (50 steps, this session only) and splitting a clip into two. Still to do: crossfade, M4A export, ringtone presets.
3. Driven by feedback: OPFS, partial decoding of long clips, loudness normalising, project backup file.
# media-studio

## Typography (font sizes)

Every font size lives in one block at the top of `src/app/globals.css` ("TYPOGRAPHY"), the same way the brand color and corner radius do.

- **Scale** (`--fs-micro` … `--fs-display-xl`): the only place a pixel value is written.
- **Roles** (`--fs-card-title`, `--fs-modal-title`, `--fs-hint`, `--fs-button`, …): what a size is *for*. Each role points at a scale step.
- Components use roles as Tailwind classes: `text-card-title`, `text-modal-title`, `text-hint`, `text-button-lg`, `text-tile-icon`, and so on. Ant Design's own text (`--fs-ui`, `--fs-button`) is read from the same tokens by `src/lib/brand.ts`.
- To resize one kind of thing everywhere, edit its role line. To retune a whole step, edit the scale line.
- Don't write `text-[15px]`, `text-sm` or `fontSize: 16`: ESLint fails on them. If no role fits, add a role in `globals.css` (and its `--text-*` alias in the `@theme` block), don't hard-code a size.
- Weight, letter spacing and line height are not tokens; keep using normal Tailwind classes for those.
