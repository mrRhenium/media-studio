/**
 * Feature flags. A flag is decided at BUILD time from an environment variable, so when it is off the
 * code behind it is left out of the bundle and its pages answer 404.
 *
 *   NEXT_PUBLIC_ENABLE_VIDEO=true   shows the Video editor.
 *
 * Local: put it in `.env.local`. Vercel: set it for "Preview" and "Development" only, and leave it unset
 * for "Production" until Video is ready to launch. Read each variable with the full
 * `process.env.NEXT_PUBLIC_...` name, or Next can't inline it.
 *
 * To keep heavy video code OUT of the production bundle while the flag is off, a dynamic `import()` must be
 * guarded by the full `process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true"` expression written in the same file
 * (the build can't see through `VIDEO_ENABLED` imported from here). See EditorClient for an example.
 */
/** Plain constants (not object properties) so the build can drop the code behind a flag that is off. */
export const VIDEO_ENABLED = process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true";

export const FEATURES = { video: VIDEO_ENABLED } as const;
