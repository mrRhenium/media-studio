import { clipLength } from "@/lib/clip";
import type {
  Clip,
  FilterId,
  Overlay,
  Project,
  TransitionType,
  VideoRatio,
} from "@/types";

/**
 * One-tap looks. A template sets the shape, the bars, a colour look, the transitions between clips and a few texts
 * and stickers with placeholder words, all on the clips the project already has. It is one undo step, and the texts it
 * adds can be edited like any other text. Applying a template again replaces the texts of the one before.
 */
export type TemplateGroup = "Social" | "Business" | "Cinematic" | "Celebrate";
export const TEMPLATE_GROUPS: TemplateGroup[] = ["Social", "Business", "Cinematic", "Celebrate"];

export interface Template {
  id: string;
  group: TemplateGroup;
  name: string;
  note: string;
  emoji: string;
  /** What it does to the clips. */
  ratio: VideoRatio;
  blur?: boolean;
  fill?: boolean;
  filter?: FilterId;
  transition?: { type: TransitionType; duration: number };
  /** Each clip is cut to at most this many seconds (from its start). */
  maxClip?: number;
  /** Texts and stickers; `at` is seconds from the start (negative = from the end) and `for` how long (-1 = to the end of the video). */
  items: Array<Partial<Overlay> & { at: number; for: number; text: string; kind: Overlay["kind"] }>;
}

export const TEMPLATE_PREFIX = "tpl-";

export const TEMPLATES: Template[] = [
  {
    id: "reel",
    group: "Social",
    name: "Reel intro",
    note: "9:16 with a bold title and quick fades",
    emoji: "🎬",
    ratio: "9:16",
    blur: true,
    transition: { type: "fade", duration: 0.4 },
    items: [
      {
        kind: "text", text: "YOUR TITLE", at: 0, for: 3, y: 0.2, size: 0.11,
        font: "bebas", strokeColor: "#000000", strokeWidth: 0.12, animIn: "pop", animOut: "fade",
      },
      {
        kind: "text", text: "tap to edit this text", at: 0.4, for: 2.6, y: 0.29, size: 0.045,
        bold: false, animIn: "slide", animOut: "fade",
      },
    ],
  },
  {
    id: "travel",
    group: "Social",
    name: "Travel diary",
    note: "Warm colours, zoom cuts and a handwritten title",
    emoji: "✈️",
    ratio: "9:16",
    blur: true,
    filter: "warm",
    transition: { type: "zoom", duration: 0.5 },
    items: [
      {
        kind: "text", text: "Travel diary", at: 0.2, for: 3, y: 0.16, size: 0.1,
        font: "pacifico", strokeColor: "#000000", strokeWidth: 0.12, animIn: "slide", animOut: "fade",
      },
      { kind: "sticker", text: "✈️", at: 0.2, for: 3, x: 0.85, y: 0.12, size: 0.13, animIn: "bounce", animOut: "fade" },
    ],
  },
  {
    id: "quick",
    group: "Social",
    name: "Quick cuts",
    note: "Fills the screen, 2 seconds per clip, fast slides",
    emoji: "⚡",
    ratio: "9:16",
    fill: true,
    maxClip: 2,
    transition: { type: "slide", duration: 0.2 },
    items: [],
  },
  {
    id: "cinema",
    group: "Cinematic",
    name: "Cinematic",
    note: "Wide, moody colours and slow fades",
    emoji: "🎞️",
    ratio: "16:9",
    filter: "drama",
    transition: { type: "fade", duration: 0.8 },
    items: [
      {
        kind: "text", text: "Your Title", at: 0.5, for: 3.5, y: 0.82, size: 0.07,
        font: "playfair", italic: true, strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade", animOut: "fade",
      },
      {
        kind: "text", text: "The End", at: -3, for: 3, y: 0.5, size: 0.09,
        font: "playfair", italic: true, strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade",
      },
    ],
  },
  {
    id: "product",
    group: "Business",
    name: "Product showcase",
    note: "Clean look, product name tag and a call to action",
    emoji: "🛍️",
    ratio: "4:5",
    blur: true,
    filter: "fresh",
    transition: { type: "fade", duration: 0.5 },
    items: [
      {
        kind: "text", text: "Product name", at: 0.3, for: 3, x: 0.3, y: 0.86, size: 0.05,
        font: "poppins", color: "#111111", box: true, boxColor: "#ffffff", boxOpacity: 1, strokeWidth: 0,
        animIn: "slide", animOut: "fade",
      },
      {
        kind: "text", text: "SHOP NOW", at: -2.5, for: 2.5, y: 0.5, size: 0.08,
        font: "poppins", box: true, boxColor: "#ff6a1a", boxOpacity: 1, strokeWidth: 0, animIn: "pop",
      },
    ],
  },
  {
    id: "corporate",
    group: "Business",
    name: "Corporate intro",
    note: "Wide, calm colours and a a name and title bar",
    emoji: "💼",
    ratio: "16:9",
    filter: "fresh",
    transition: { type: "fade", duration: 0.6 },
    items: [
      {
        kind: "text", text: "Your Name\nJob title · Company", at: 0.6, for: 4, x: 0.25, y: 0.82, size: 0.04,
        font: "poppins", align: "left", box: true, boxColor: "#0a3d91", boxOpacity: 0.92, strokeWidth: 0,
        animIn: "slide", animOut: "fade",
      },
    ],
  },
  {
    id: "announce",
    group: "Business",
    name: "Announcement",
    note: "A bold NEW tag, a headline and a follow call",
    emoji: "📣",
    ratio: "9:16",
    blur: true,
    transition: { type: "slide", duration: 0.3 },
    items: [
      {
        kind: "text", text: "NEW", at: 0.2, for: 3, x: 0.2, y: 0.12, size: 0.06,
        font: "bebas", box: true, boxColor: "#e5412d", boxOpacity: 1, strokeWidth: 0, animIn: "pop", animOut: "fade",
      },
      {
        kind: "text", text: "Big news is here", at: 0.4, for: 3, y: 0.22, size: 0.09,
        font: "poppins", strokeColor: "#000000", strokeWidth: 0.14, animIn: "bounce", animOut: "fade",
      },
      {
        kind: "text", text: "Follow for more", at: -2.5, for: 2.5, y: 0.82, size: 0.055,
        font: "poppins", box: true, boxOpacity: 0.6, animIn: "fade",
      },
    ],
  },
  {
    id: "tutorial",
    group: "Business",
    name: "How-to",
    note: "A step tag in the corner and a caption underneath",
    emoji: "📘",
    ratio: "16:9",
    filter: "fresh",
    transition: { type: "fade", duration: 0.4 },
    items: [
      {
        kind: "text", text: "Step 1", at: 0.2, for: 4, x: 0.12, y: 0.1, size: 0.04,
        font: "poppins", box: true, boxColor: "#0a84ff", boxOpacity: 1, strokeWidth: 0, animIn: "slide", animOut: "fade",
      },
      {
        kind: "text", text: "Explain what happens here", at: 0.4, for: 4, y: 0.88, size: 0.04,
        font: "poppins", box: true, boxOpacity: 0.6, animIn: "fade", animOut: "fade",
      },
    ],
  },
  {
    id: "quote",
    group: "Business",
    name: "Quote",
    note: "A big quote in a serif font with the name below",
    emoji: "❝",
    ratio: "4:5",
    blur: true,
    filter: "fade",
    transition: { type: "fade", duration: 0.8 },
    items: [
      {
        kind: "text", text: "“Your quote goes here”", at: 0.4, for: 4, y: 0.45, size: 0.075,
        font: "playfair", italic: true, strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade", animOut: "fade",
      },
      {
        kind: "text", text: "— Name", at: 1, for: 3.4, y: 0.57, size: 0.04,
        font: "poppins", bold: false, strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade", animOut: "fade",
      },
    ],
  },
  {
    id: "vlog",
    group: "Social",
    name: "Day in my life",
    note: "Soft colours, slides and a handwritten title",
    emoji: "📹",
    ratio: "9:16",
    blur: true,
    filter: "fresh",
    transition: { type: "slide", duration: 0.3 },
    items: [
      {
        kind: "text", text: "Day in my life", at: 0.2, for: 3, y: 0.17, size: 0.12,
        font: "caveat", strokeColor: "#000000", strokeWidth: 0.12, animIn: "type", animOut: "fade",
      },
      { kind: "sticker", text: "📹", at: 0.2, for: 3, x: 0.86, y: 0.1, size: 0.12, animIn: "pop", animOut: "fade" },
    ],
  },
  {
    id: "food",
    group: "Social",
    name: "Food",
    note: "Bright and warm with a tasty title",
    emoji: "🍜",
    ratio: "4:5",
    filter: "vivid",
    transition: { type: "zoom", duration: 0.4 },
    items: [
      {
        kind: "text", text: "So yummy!", at: 0.2, for: 3, y: 0.15, size: 0.11,
        font: "pacifico", color: "#ffd60a", strokeColor: "#000000", strokeWidth: 0.14, animIn: "bounce", animOut: "fade",
      },
      { kind: "sticker", text: "😋", at: 0.2, for: 3, x: 0.86, y: 0.12, size: 0.13, animIn: "pop", animOut: "fade" },
      {
        kind: "text", text: "Recipe in the caption", at: -3, for: 3, y: 0.88, size: 0.045,
        font: "poppins", box: true, boxOpacity: 0.6, animIn: "slide",
      },
    ],
  },
  {
    id: "fitness",
    group: "Social",
    name: "Workout",
    note: "Punchy 3 second cuts, dark colours, loud title",
    emoji: "💪",
    ratio: "9:16",
    fill: true,
    filter: "drama",
    maxClip: 3,
    transition: { type: "slide", duration: 0.2 },
    items: [
      {
        kind: "text", text: "NO EXCUSES", at: 0.2, for: 2.8, y: 0.15, size: 0.13,
        font: "bebas", strokeColor: "#000000", strokeWidth: 0.14, animIn: "pop", animOut: "fade",
      },
      { kind: "sticker", text: "🔥", at: 0.2, for: 2.8, x: 0.88, y: 0.1, size: 0.12, animIn: "bounce", animOut: "fade" },
    ],
  },
  {
    id: "music",
    group: "Social",
    name: "Music vibe",
    note: "Moody colours with a now-playing tag",
    emoji: "🎧",
    ratio: "9:16",
    blur: true,
    filter: "drama",
    transition: { type: "fade", duration: 0.7 },
    items: [
      {
        kind: "text", text: "Now playing", at: 0.3, for: 4, y: 0.86, size: 0.05,
        font: "mono", box: true, boxOpacity: 0.6, animIn: "type", animOut: "fade",
      },
      { kind: "sticker", text: "🎵", at: 0.3, for: 4, x: 0.15, y: 0.78, size: 0.1, animIn: "bounce", animOut: "fade" },
    ],
  },
  {
    id: "bw",
    group: "Cinematic",
    name: "Black & white film",
    note: "Timeless black and white with slow fades",
    emoji: "🖤",
    ratio: "16:9",
    filter: "bw",
    transition: { type: "fade", duration: 1 },
    items: [
      {
        kind: "text", text: "Your Title", at: 0.6, for: 3.5, y: 0.5, size: 0.09,
        font: "playfair", italic: true, strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade", animOut: "fade",
      },
    ],
  },
  {
    id: "retro",
    group: "Cinematic",
    name: "Retro camcorder",
    note: "Faded old-tape colours with a REC stamp",
    emoji: "📼",
    ratio: "4:3",
    filter: "sepia",
    transition: { type: "fade", duration: 0.3 },
    items: [
      {
        kind: "text", text: "● REC", at: 0, for: -1, x: 0.14, y: 0.08, size: 0.05,
        font: "mono", color: "#ff3b30", strokeColor: "#000000", strokeWidth: 0.12,
      },
      {
        kind: "text", text: "12.12.1998", at: 0, for: -1, x: 0.82, y: 0.92, size: 0.04,
        font: "mono", color: "#ffd60a", strokeColor: "#000000", strokeWidth: 0.12,
      },
    ],
  },
  {
    id: "trailer",
    group: "Cinematic",
    name: "Movie trailer",
    note: "Dark, wide, with a coming soon card and title",
    emoji: "🎥",
    ratio: "16:9",
    filter: "drama",
    transition: { type: "fade", duration: 0.5 },
    items: [
      {
        kind: "text", text: "COMING SOON", at: 0.3, for: 2.5, y: 0.5, size: 0.08,
        font: "bebas", strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade", animOut: "fade",
      },
      {
        kind: "text", text: "YOUR TITLE", at: -3, for: 3, y: 0.5, size: 0.13,
        font: "bebas", strokeColor: "#000000", strokeWidth: 0.1, animIn: "pop",
      },
    ],
  },
  {
    id: "wedding",
    group: "Celebrate",
    name: "Wedding",
    note: "Soft, warm and romantic with a script title",
    emoji: "💍",
    ratio: "4:5",
    blur: true,
    filter: "warm",
    transition: { type: "fade", duration: 0.9 },
    items: [
      {
        kind: "text", text: "Forever begins", at: 0.4, for: 3.5, y: 0.15, size: 0.11,
        font: "pacifico", strokeColor: "#000000", strokeWidth: 0.1, animIn: "fade", animOut: "fade",
      },
      { kind: "sticker", text: "💍", at: 0.4, for: 3.5, x: 0.5, y: 0.26, size: 0.1, animIn: "pop", animOut: "fade" },
    ],
  },
  {
    id: "diwali",
    group: "Celebrate",
    name: "Festival wishes",
    note: "Bright, square, with lamps and sparkles",
    emoji: "🪔",
    ratio: "1:1",
    filter: "vivid",
    transition: { type: "zoom", duration: 0.5 },
    items: [
      {
        kind: "text", text: "Happy Diwali", at: 0.2, for: 3.5, y: 0.18, size: 0.11,
        font: "pacifico", color: "#ffd60a", strokeColor: "#7a1f00", strokeWidth: 0.16, animIn: "bounce", animOut: "fade",
      },
      { kind: "sticker", text: "🪔", at: 0.2, for: 3.5, x: 0.12, y: 0.12, size: 0.13, animIn: "pop", animOut: "fade" },
      { kind: "sticker", text: "✨", at: 0.3, for: 3.4, x: 0.88, y: 0.12, size: 0.13, animIn: "pop", animOut: "fade" },
      {
        kind: "text", text: "Wishing you joy and light", at: 0.6, for: 3.1, y: 0.88, size: 0.05,
        font: "poppins", box: true, boxOpacity: 0.55, animIn: "slide", animOut: "fade",
      },
    ],
  },
  {
    id: "graduation",
    group: "Celebrate",
    name: "Graduation",
    note: "Proud and bright with a big congratulations",
    emoji: "🎓",
    ratio: "4:5",
    filter: "vivid",
    transition: { type: "fade", duration: 0.5 },
    items: [
      {
        kind: "text", text: "CONGRATS!", at: 0.2, for: 3.5, y: 0.15, size: 0.12,
        font: "bebas", color: "#ffd60a", strokeColor: "#000000", strokeWidth: 0.14, animIn: "pop", animOut: "fade",
      },
      { kind: "sticker", text: "🎓", at: 0.2, for: 3.5, x: 0.88, y: 0.1, size: 0.13, animIn: "bounce", animOut: "fade" },
    ],
  },
  {
    id: "party",
    group: "Celebrate",
    name: "Celebration",
    note: "Square, bright colours, confetti stickers",
    emoji: "🎉",
    ratio: "1:1",
    filter: "vivid",
    transition: { type: "zoom", duration: 0.4 },
    items: [
      {
        kind: "text", text: "Happy Birthday!", at: 0.2, for: 3.5, y: 0.2, size: 0.1,
        font: "pacifico", color: "#ffd60a", strokeColor: "#000000", strokeWidth: 0.14, animIn: "bounce", animOut: "fade",
      },
      { kind: "sticker", text: "🎉", at: 0.2, for: 3.5, x: 0.12, y: 0.12, size: 0.13, animIn: "pop", animOut: "fade" },
      { kind: "sticker", text: "🎂", at: 0.4, for: 3.3, x: 0.88, y: 0.12, size: 0.13, animIn: "pop", animOut: "fade" },
    ],
  },
  {
    id: "clean",
    group: "Business",
    name: "Clean caption",
    note: "Keeps the shape, adds a caption at the bottom",
    emoji: "💬",
    ratio: "original",
    items: [
      {
        kind: "text", text: "Your caption here", at: 0.3, for: 4, y: 0.86, size: 0.055,
        box: true, boxOpacity: 0.55, animIn: "fade", animOut: "fade",
      },
    ],
  },
];

/** The project with the template applied (nothing in `project` is changed). */
export function applyTemplate(project: Project, t: Template, newId: () => string): Project {
  const last = project.clips.length - 1;
  const clips: Clip[] = project.clips.map((c, i) => {
    const next: Clip = { ...c };
    if (t.maxClip && next.end - next.start > t.maxClip * (c.speed ?? 1))
      next.end = next.start + t.maxClip * (c.speed ?? 1);
    if (t.fill !== undefined) next.fill = t.fill ? true : undefined;
    if (t.filter) next.filter = t.filter === "none" ? undefined : { id: t.filter, strength: 1 };
    next.transition = t.transition && i < last ? { ...t.transition } : undefined;
    return next;
  });
  const total = clips.reduce((s, c) => s + clipLength(c), 0);
  const mine: Overlay[] = t.items.flatMap((it) => {
    const { at, for: len, ...rest } = it;
    const start = Math.max(0, at < 0 ? total + at : at);
    if (start >= total - 0.1) return [];
    return [
      {
        id: TEMPLATE_PREFIX + newId(),
        x: 0.5,
        y: 0.5,
        size: 0.07,
        color: "#ffffff",
        box: false,
        ...rest,
        start,
        duration: len < 0 ? total - start : Math.min(len, total - start),
      } as Overlay,
    ];
  });
  return {
    ...project,
    clips,
    ratio: t.ratio,
    background: t.blur ? "blur" : undefined,
    overlays: [
      ...(project.overlays ?? []).filter((o) => !o.id.startsWith(TEMPLATE_PREFIX)),
      ...mine,
    ],
  };
}
