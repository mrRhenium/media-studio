# KiNiStudio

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
# KiNiStudio

## Typography (font sizes)

Every font size lives in one block at the top of `src/app/globals.css` ("TYPOGRAPHY"), the same way the brand color and corner radius do.

- **Scale** (`--fs-micro` … `--fs-display-xl`): the only place a pixel value is written.
- **Roles** (`--fs-card-title`, `--fs-modal-title`, `--fs-hint`, `--fs-button`, …): what a size is *for*. Each role points at a scale step.
- Components use roles as Tailwind classes: `text-card-title`, `text-modal-title`, `text-hint`, `text-button-lg`, `text-tile-icon`, and so on. Ant Design's own text (`--fs-ui`, `--fs-button`) is read from the same tokens by `src/lib/brand.ts`.
- To resize one kind of thing everywhere, edit its role line. To retune a whole step, edit the scale line.
- Don't write `text-[15px]`, `text-sm` or `fontSize: 16`: ESLint fails on them. If no role fits, add a role in `globals.css` (and its `--text-*` alias in the `@theme` block), don't hard-code a size.
- Weight, letter spacing and line height are not tokens; keep using normal Tailwind classes for those.

## Video editor (behind a feature flag)

Video lives in the same app (`/video`, same editor screen as audio) but is **hidden until you switch it on**, so audio users never see half-finished work.

- Flag: `NEXT_PUBLIC_ENABLE_VIDEO=true` (see `src/lib/features.ts`). Locally it is set in `.env.local`.
- **Vercel:** set it for **Preview** and **Development** only. Leave it unset for **Production** until launch. With it off, `/video` is a 404, "New project" creates audio directly, video projects are hidden, and the video export engine (`mediabunny`) is not in the shipped JavaScript.
- **Launch:** set `NEXT_PUBLIC_ENABLE_VIDEO=true` for Production and redeploy.
- Heavy video code must be loaded with `import()` behind the full `process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true"` expression, written in the same file, or it will still ship (see `EditorClient.tsx`).
- Editor layout (CapCut-style): `src/components/editor/VideoWorkspace.tsx` has the picture, play/undo/redo, the timeline (filmstrip clips, fixed centre playhead, ruler, pinch zoom, drag handles to trim, long-press to move) and the bottom toolbar. Trim/Split/Volume sheets are still used for fine edits.
- Per-clip video edits (`Clip.speed`, `rotate`, `flip`, `fill`, `volume`) are applied the same way in the preview (`src/lib/video/player.ts`) and in the export (`src/lib/video/export.ts`). Use `clipLength()` / `clipSpeed()` / `shownSize()` from `src/lib/clip.ts` for any length or size maths, never `end - start`. Speed changes the pitch too (the same in preview and export).
- Video files are stored unchanged in the same storage as audio, with small preview pictures. Export (`src/lib/video/export.ts`) decodes and re-encodes on the device with WebCodecs and writes an MP4.

### Video editor: looks, transitions, text and stickers

- **Filter / Adjust** (per clip): 7 presets with a strength slider, plus brightness, contrast and saturation. Shown with a CSS `filter` in the preview and the same values on the export canvas (`ctx.filter`, with a per-pixel fallback in `src/lib/video/fx.ts` for Safari).
- **Transition** (per clip, applies at its end): Fade, Zoom or Slide with a length of 0.2–1.5 s. These are dip-style: the tail of one clip and the head of the next are faded, zoomed or slid, half the length on each side. They are not overlapping crossfades. Only seen while playing and in the export.
- **Text and stickers** (`Project.overlays`): placed by dragging on the picture, timed with a bar under the clips. Sizes are shares of the picture width, so the export matches the preview.
  Text has Font (7 families, loaded with the app in `app/layout.tsx`, so they work offline), Size, Color (presets or any colour), Stroke (colour and width), Box (colour and opacity) and Style (bold, italic, alignment), plus opacity. Missing settings mean the default look; `textLook()` in `src/lib/video/fx.ts` resolves them for the preview and the export alike.

### Video editor: music, voice-overs, fades and long videos

- **Audio tracks** (`Project.audioTracks`): music from a file (or the sound of a video) and voice-overs recorded with the microphone. They sit in their own lane under the clips and text; drag to move, drag the ends to trim, Split, Delete, volume and fades. Files are stored like clip audio (so undo, the start-up clean-up and "damaged project" checks include them). The preview plays them with Web Audio (`VideoPlayer.setTracks`); the export mixes them into the 4-second sound chunks (`prepareTracks` in `src/lib/video/export.ts`) and keeps the sum from clipping.
- **Fade** (per clip, `fadeIn` / `fadeOut`): darkens the picture to black and lowers the sound together (`fxAt` for the picture, the existing gain curve for the sound).
- **Long videos:** the finished MP4 is written to a scratch file in the browser's private file area (`src/lib/video/temp.ts`, cleaned before the next export and at start-up) instead of being held in memory; browsers without it fall back to memory. The Download sheet suggests smaller settings above about 400 MB.
- **Safari / no audio encoder:** `canEncodeAudio()` tells the Download sheet before the work starts that the video will have no sound.

### Video editor: video on top, green screen and motion

- **Video on top** (`Project.pips`, the Overlay tool): a second video shown in a window over the main one, with its own lane on the timeline (drag to move, drag the ends to trim). Size, position, opacity and volume are in its Edit panel. The preview is `PipLayer.tsx` (one `<video>` per window, started, stopped and kept in step by `VideoPlayer.syncPips`); the export reads each window's frames with a `CanvasSink` and draws them between the main picture and the text, and mixes its sound in with the music.
- **Clip tools on videos and pictures on top**: Split, Duplicate, Speed (video), Duration (picture), Volume, Filter, Adjust, Fade, Animate (pop, slide up, bounce), Crop, Freeze (video), Reverse (video), Rotate and Mirror, next to Edit, Green screen, Blend and Layers. The optional `Pip` fields have the same names as a clip's, so the clip's own panels work on them through `pipAsClip()` (`src/lib/video/pip.ts`). That file also holds the length on the timeline (`(end - start) / speed`), the moment in the file, and the fade and animation, shared by the preview (`syncPips`) and the export. A speed changes the pitch, as it does on a clip. Freeze cuts the video on top at the playhead and puts that frame between the halves as a 3 s picture on top (a PNG, so its length can be changed); Reverse replaces its used part with a backwards copy (up to 30 s). Ramp and Silences are for timeline clips only.
- **Green screen** (`Pip.chroma`): one colour of the window becomes see-through (`applyChromaKey` in `src/lib/video/fx.ts`, measured on colour only so shadows go too). The preview draws a keyed window on a canvas; the export runs the same function on the frame.
- **Motion** (`Overlay.to`): a text or sticker moves smoothly from its own position, size and opacity to the last keyframe over the time it shows (`overlayAt`). The Motion panel has ready-made presets and sliders for where it ends.
- Not built yet: automatic captions (needs a speech-to-text model).

In the editor the window itself can be moved on the picture: one finger drags it, two fingers pinch it bigger or smaller, and the round handle at its corner resizes it with a mouse (`PipLayer` with `interactive`). Each drag is one undo step; the Edit panel's sliders stay as a fine-tune and are saved first when the window is grabbed.

**Pictures on top and blend modes.** The Overlay picker also takes a PNG, JPG, WebP, GIF or AVIF picture. It becomes a `Pip` with `kind: "image"` (stored like a video, with no length or sound; it shows for 5 s and its bar's ends stretch it). `Pip.blend` (Normal, Darken, Multiply, Color burn, Lighten, Screen, Plus lighter, Color dodge, Overlay, Soft light, Hard light, Difference, Exclusion, Hue, Saturation, Color, Luminosity; list in `src/lib/video/blend.ts`) is CSS `mix-blend-mode` in the preview and `globalCompositeOperation` in the export. For the preview to blend with the video below, `PipLayer` must not create a stacking context (no z-index or transform on its boxes); the stage's play button therefore comes before it in the page. An animated GIF shows its first frame only.

### Video editor: video shape (Reels, Shorts, square, feed, YouTube)

`Project.ratio` (`original`, `9:16`, `1:1`, `4:5`, `16:9`, `4:3`; the **Shape** tool) sets the shape of the picture. `canvasAspect()` in `src/lib/video/ratio.ts` gives it to the preview, the player popup and `outputSize()` (the export), so all three agree. Clips are fitted inside the shape with black bars (the per-clip Fill crops instead). The editor's `VideoStage` draws the picture as a box in that shape inside the free space, which is also the box the text, stickers and videos on top are placed in. The export size never goes above the first clip's own short side.

### Video editor: crop

`Clip.crop` (`{ x, y, w, h }`, fractions of the picture as stored in the file, before Rotate and Mirror) keeps only part of a clip's picture. The **Crop** tool opens `CropPage` (a full page with one still picture, turned and mirrored as shown, and a box with corner handles; shapes Free, 9:16, 1:1, 4:5, 16:9). `src/lib/video/crop.ts` converts between the shown box and the stored crop. The preview (`VideoPlayer.look`) enlarges the whole picture so the kept part fits the stage and cuts the rest away with `clip-path`; the export draws only the kept part. `shownSize()` uses the kept size, so the Original shape follows a cropped first clip. **Corners** (Sharp, Rounded, Circle) set `ClipCrop.round` (0 to 1 of half the kept part's shorter side; Circle also picks 1:1): a rounded `clip-path` inset in the preview, `roundRect` + `clip()` in the export.

### More › Font Size and Font Family

Both are saved in a cookie (`fontsize4`, `fontfamily`, see `src/lib/appearance.ts`) and read in `app/layout.tsx`, so the first paint already has the right look. They are applied as `data-font-size` / `data-font` on `<html>`. Font Size works because every pixel value in the scale at the top of `globals.css` is written `calc(Npx * var(--fs-scale, 1))`; Font Family works through `--app-font`. A new typeface: add its stack in `globals.css`, an option in `FONT_FAMILIES`, and load it in `layout.tsx` if it is not a system font. Ant Design's own text follows through `Providers.tsx`.

### Video editor: export options, freeze, reverse and blurred bars

- **Download sheet** (`VideoExportSheet.tsx`): *Save as* Video, MP3 or M4A (sound only: `renderVideo({ audioOnly })` makes the same mix as the video's sound, with speed, fades, music, voice-overs and videos on top), quick settings (Best, Standard, WhatsApp = 480p small) and *Cut into parts* (30 s / 60 s, for WhatsApp Status). Parts are made one after another from `sliceTimeline()` (`src/lib/video/slice.ts`), which cuts clips, texts, music and videos on top to the range and keeps fades and transitions only at real ends; each part is saved with its own tap. `keepEarlier` stops a later part from deleting an earlier part's scratch file (`temp.ts`).
- **Screen stays on** while any export runs (`src/lib/wake-lock.ts`, asked for again when the page comes back).
- **Ringtone** (audio Download sheet): `ringtoneClips()` keeps the first 30 or 40 seconds and fades the end out.
- **Freeze** and **Reverse** (`src/lib/video/generate.ts`): both make a small new MP4 from the clip and add it like an imported video (`EditorClient.makeClip`). Freeze holds the frame under the playhead for 3 s between the two halves of the clip. Reverse replaces the clip with a backwards copy (picture and sound; clips up to `MAX_REVERSE_SECONDS`, because the frames are held in memory as JPEGs while it is made).
- **Blurred bars** (`Project.background = "blur"`, in the Shape panel): a dark, blurred copy of the picture fills the bars around a clip that does not match the shape. Preview: `VideoPlayer.setBackdrop` draws a 64 px copy every screen frame behind the pictures. Export: the same small copy is drawn smoothly enlarged behind the clip.
- **Share to KiNiStudio** (`manifest.ts` `share_target`, `public/sw.js`, `src/lib/shared-files.ts`): the service worker catches the shared files, the home page starts a project (video when a video was shared and video is on), and the editor adds the files once it is open. Needs the installed app on HTTPS (the service worker runs in production builds only).
- **Cover** (`Project.cover`, the Cover tool): the picture that stands for a video. "Use this frame" takes the frame under the playhead and stores it as a small JPEG on the project; the project list shows it on the card (a video with no cover shows a frame of its first clip). "Save picture" downloads the same frame at up to 1080p as a JPG (a thumbnail for YouTube and so on). `renderStill()` (`src/lib/video/still.ts`) draws it with the export's own code, so it has the shape, blurred bars, texts, stickers and videos on top exactly as the finished video; it starts an export on a one-moment copy of the project (`stillTimeline`) and stops after the first picture. "From gallery" picks a picture from the phone instead: it is cut to the video's shape (the middle of it, 480 px on the short side) and stored the same way. Setting a cover is not an undo step.

### Batch 2: backup, subtitles, animation, sound fixes, ramps, smooth joins

- **Card watermark** (`ProjectList`): a big, very faint camera (video, violet) or headphones (audio, orange) sits behind each project card, level, in the top-right corner just left of the ⋮ button (small, not cropped); its size is the `--fs-watermark` token and the card clips it.
- **Cover tile on the video timeline** (`VideoWorkspace`, at the far left of the timeline, `COVER_W` wide and the full height of the timeline): a small tile with a "+ Cover" hint until a cover is set, then the picture with an eye badge (opens the whole picture in `CoverPopup`) and a pencil badge; tapping the tile opens the Cover panel. It is hidden with no clips and its taps don't clear the selection.
- **Cover in the video player popup** (`VideoPlayerModal`): while the video is at 0:00 and not playing, the cover is shown whole (fitted on black) over the picture, under the play button; it goes away when playback starts or the position is moved.
- **Cover thumbnails** (`CoverThumb`, used by the video Cover panel and the audio cover row): the picture is a fixed-size box that cuts the image to fill it (absolutely positioned, so a tall or wide picture can't stretch the panel); tapping it (eye badge) opens the whole picture, fitted and uncut, in a popup that closes with Close or a tap outside.
- **Cover picture for audio projects** (`AudioCoverRow`, above the clip list once a project has a clip): one picture from the gallery, kept whole (its own proportions, nothing cut off; only a side longer than 2048 px is shrunk) as a JPEG in `Project.cover` (the same field a video's cover uses, so backup and restore carry it). The project card shows it instead of the headphones tile, with the length in the corner. The player popup shows it too (the whole picture, fitted, with a small equalizer badge while playing); without a cover it keeps the orange square tile. Cover changes are not part of Undo (as in the video editor).
- **Backup and restore** (`src/lib/storage/backup.ts`): the ⋮ menu of a project has *Back up to a file*, and *Select projects* (or pressing and holding a card for half a second) starts a select mode (tick cards, *Select all*, then *Back up*: all of them go into **one** file, damaged ones left out and named; *Move* puts them all in one category with the shared `CategoryPicker`, which takes a list (nothing pre-picked when they are in different categories); *Delete* sends them all to the Recycle Bin after one question; the selection bar replaces the bottom tabs via `body[data-selecting]`, and Back, Cancel or a tap anywhere outside the cards, the bar and popups leaves select mode; that tap does nothing else, and scrolling doesn't count). *More › Restore from backup* takes one or more files at once and brings every project in them back as a **new** project (new ids, the original is never touched; its created and edited dates are kept, so the list comes back in the same order), in a category of the name it had (made if missing). A project whose original is still here unchanged, or that was already restored from the same backup (`Project.restoredFrom`), is left out; a file that can't be read is skipped and named, the rest go on. The `.kinistudio` file is `MAGIC` (`KINISTUDIO-BACKUP-2`, version 1 files with one project are still read), a 4-byte length, a JSON description (`projects`: each project without its cover, its category name, each file's metadata, waveform as base64; and the byte length of every media piece), then the media pieces back to back. It is built with `new Blob([...])` from the stored blobs, so nothing large is read into memory; restoring reads each piece with `file.slice()`.
- **Subtitles** (`src/lib/video/srt.ts`, the Subtitles tool): *Import .srt* (also reads `.vtt` style times) turns each cue into a text along the bottom, timed like the file, as one undo step; cues after the end of the video are skipped. *Save .srt* writes the video's texts (stickers left out) as an `.srt`.
- **Text looks** (`TEXT_PRESETS` in `fx.ts`, first tab of the text panel): Classic, Boxed, Caption, Title, Script, Elegant, Label, Neon. Each sets font, colour, outline and box in one tap.
- **Appear / disappear animations** (`Overlay.animIn` / `animOut`, the Animate tool): Fade, Pop, Slide up, Bounce, Typing (text only). `overlayAt()` returns a transient `pose` (scale, shift, share of letters shown) that `drawOverlay` (export) and `OverlayLayer` (preview) both use. The text being edited is always drawn fully (`still`), so an animation never hides it.
- **Keyframes** (`Overlay.keys`, in the Motion panel): extra keyframes between the start and `to`, added at the playhead with *+ Keyframe*; the four sliders edit the chosen one (Start, a keyframe, End). One move eases in and out; with keyframes the path is straight between them.
- **Animated GIFs on top** are now animated in the export: `decodeGif()` (`export.ts`) reads every frame with `ImageDecoder` (at most about 48 million pixels of frames; longer GIFs keep every other frame) and loops it for as long as the picture shows. Without `ImageDecoder` a GIF shows its first frame.
- **Year counter** (in Templates; `Overlay.counter`, `src/lib/video/counter.ts`): an intro that fills the screen with a colour and cuts the digits out of it, so the video shows through them. The years count from one to the other (up or down), the last one holds, then the view flies into the stroke of a digit until only the video is left. The flight aims at the roomiest solid spot of the last year, worked out from its pixels, and zooms as far as that needs. Its length on the timeline sets how fast it counts. `drawCounter()` draws it in both the preview (`CounterCanvas`, every frame) and the export.
- **Auto captions** (Subtitles panel; `src/lib/video/captions.ts`, `src/workers/captions.worker.ts`): Whisper in a worker. Fast (tiny, ~40 MB), Better (base, ~80 MB) and Best (small, ~250 MB). Only Best writes Hindi and the other Indian languages in their own script; the smaller two turn that speech into English, so picking one of those languages switches to Best, and a warning says so after Auto-detect. Auto-detect really detects: the worker asks the model for the first token of its answer (always the language) on the first stretch of speech and uses it for the whole video; without a language the model assumes English. The worker posts `up` when its code runs; nothing is sent before that.
  - **Speed.** On the graphics chip (WebGPU, fp16 encoder + q4f16 decoder) when the browser has WebGPU with `shader-f16`, else on the processor (WebAssembly, q8); GPU files are larger (~60 / 105 / 310 MB). If the GPU run fails, the same run is redone on the processor and the GPU stays off on that device (localStorage `kinistudio-captions-gpu-off`). Long silences are cut down to 1 s before listening (`packSpeech`: 20 ms energy steps against the clip's own quiet level, pauses under 1 s kept, 0.3 s margin) and times are mapped back (`unpackCue`, a line is kept inside one stretch of speech). A sentence that runs past a 28 s window cut is left for the next window, which starts where it starts (no doubled lines). The worker stays alive with its model loaded between runs (one request at a time, released after 5 min unused and when the editor closes), and opening the panel preloads the last-used quality if it is already downloaded.
  - **Removing models.** More → Speech models (`SpeechModelsModal`, shown only with the video flag on) lists Fast / Better / Best (downloaded or not) with the languages each writes (`modelLanguages`), and for downloaded ones the size and which chip they were downloaded for (a stopped download and files from older versions are named), from Cache Storage `transformers-cache`; each can be removed on its own (`removeSpeechModel`), and Remove all also deletes the shared speech engine files.
- **Service worker and workers**: every worker in a production build starts from one `turbopack-worker-*.js` file, and the part after `#` in its address says which code it loads. `sw.js` therefore hands worker scripts over as new responses (`asWorker`), or a saved copy would start every worker with the code of the first one saved (this broke captions in production: the speech worker ran the MP3 encoder). Dev has no service worker, so check workers in a production build.
- **Sound fixes** (audio clips, *Edit Clip › Sound Settings*): *Even out volume* stores `Clip.gain`, worked out from the stored waveform of the kept part (`src/lib/audio/level.ts`; no decoding); *Cut low rumble* (`Clip.clean`) is a 100 Hz high-pass (`src/lib/audio/filter.ts`: a biquad in `renderMix` and in the M4A path, a `BiquadFilterNode` in the preview). `clipGain()` is what every engine plays at.
- **Smooth joins** (`Project.crossfade`, audio editor): the end of each clip fades out while the next one fades in (equal power), 0.5 / 1 / 2 s, so the mix is shorter by each overlap (`src/lib/audio/crossfade.ts`). `renderMix` holds back each clip's end and mixes it into the next start; `PreviewPlayer.play(items, from, crossfade)` starts the next clip early with gain curves. M4A is not offered while smooth joins are on (that engine does not overlap clips).
- **Speed ramps** (`src/lib/video/ramp.ts`, the Ramp tool): Slow-mo, Burst, Speed up, Slow down cut the clip into five equal parts at different speeds (multiples of the clip's own speed). They are ordinary clips, so undo, trim and export need nothing new. The speed changes in steps, not as a smooth curve.
- **M4A for audio projects** (Download sheet, only when video is on, because it uses the video export engine) and a *Did it download?* question after saving parts.
- Not built: overlapping video transitions (the next clip starting under the end of the last one; today's transitions dip through the cut and keep the length), echo and voice-pitch effects, automatic noise removal.

### Tier 3: captions, silences, templates

- **Auto captions** (Subtitles panel, `src/lib/video/captions.ts`, `src/workers/captions.worker.ts`, dependency `@huggingface/transformers`): a small Whisper model (Fast = `whisper-tiny`, Better = `whisper-base`, Best = `whisper-small`) runs in a worker on the phone. The clip's sound is read with mediabunny, mixed to mono 16 kHz, and transcribed in 30 s windows; segments become texts along the bottom, timed on the video (clip speed taken into account; long lines are split into readable captions). Nothing of the video leaves the device, but the **first use needs the internet**: the model files come from the model host and are kept in the browser's cache, and the library fetches its WebAssembly runtime from a public CDN (its default) and caches it too. Limit: `MAX_CAPTION_SECONDS` (10 minutes) per run. The code is only loaded behind `NEXT_PUBLIC_ENABLE_VIDEO` (`caption-options.ts` holds the small shared constants).
- **Cut silences** (`src/lib/video/silence.ts`, More › Clip): finds quiet stretches from the clip's waveform (judged against the clip's own loud level; Gentle / Normal / Tight = 0.9 / 0.5 / 0.3 s of quiet) and splits the clip into the parts with sound, keeping 0.12 s of padding. Video files are stored without a waveform, so `fileLevels()` (`levels.ts`) makes one on first use and stores it.
- **Templates** (`src/lib/video/templates.ts`, `TemplatesSheet.tsx`, More › Video): 21 ready-made looks in four groups (chips: All / Social / Business / Cinematic / Celebrate): Social (Reel intro, Travel diary, Quick cuts, Vlog, Food, Fitness, Music), Business (Clean caption, Product showcase, Corporate intro with a lower third, Announcement, Tutorial, Quote), Cinematic (Cinematic, Black & white, Retro camcorder, Movie trailer), Celebrate (Celebration, Wedding, Diwali, Graduation). A template sets the shape, bars, colour look, fill, transitions, an optional per-clip length and a few placeholder texts and stickers (ids start with `tpl-`, so applying another template replaces them). One undo step.
- Not built: text-to-speech / AI voice, and background removal for people (each needs its own on-device model and a per-frame step in the preview and the export).


### Cross-dissolve transition

- **Transition › Dissolve** (on a clip that has another clip after it). Unlike Fade, Zoom and Slide, the next clip starts early, under the end of this one, and fades in over it, so the clips are both on screen and the video gets shorter by the overlap. Overlap 0.2 to 3 s (1 s to begin with), at most 40 % of the shorter clip, and a curve: Even, Ease in, Ease out, Smooth. The sound crossfades with equal loudness.
- Time arithmetic lives in `src/lib/clip.ts` (`overlapAfter`, `slotLength`, `clipStarts`, `videoLength`): a clip's tile on the timeline is its own stretch (its length less the overlap). The preview (`player.ts`: `overlapNext`, `ghost`) plays both clips at once; the export (`export.ts`) draws the next clip over the end of this one and mixes the two sounds. Slicing the timeline (`slice.ts`) keeps a dissolve only between two pieces that still overlap.

### Photos as clips

- **Add** takes photos (JPG, PNG, WebP, GIF, AVIF) as well as videos. A photo becomes a 3 s clip, so trim, transitions, filters, texts, crop, music and export work on it like on any clip.
- **Duration** (in place of Speed for a photo): 3 / 5 / 10 / 15 / 30 / 60 s, a slider from 0.5 to 60 s, and **Match the music**, which sets the photo so the video ends with the last music or voice-over.
- On import the photo is turned upright, made at most 1920 px on its longer side and stored as a silent 60 s video at 2 frames a second (`photoClipFile` in `generate.ts`, `Clip.still`). The export draws a still clip at 30 frames a second. An animated GIF shows its first picture only.
