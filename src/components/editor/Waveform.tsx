"use client";

import { useEffect, useRef, useState } from "react";
import { PEAKS_PER_SECOND } from "@/constants/limits";
import { useTheme } from "@/components/providers/Providers";

interface Props {
  peaks?: Uint8Array;
  /**
   * Video: small pictures spread evenly over the whole file (`duration` seconds). They are shown instead of
   * the waveform, and everything else (cut handles, split marker, seeking, zoom) works the same.
   */
  backdrop?: string[];
  /** The visible part of the file, in seconds. */
  viewStart: number;
  viewEnd: number;
  /** Cut points. Audio outside them is drawn dim. */
  selStart?: number;
  selEnd?: number;
  height?: number;
  /** Drag handles to move the cut points. */
  onChange?: (start: number, end: number) => void;
  /** Called when a drag begins (so playback can stop). */
  onDragStart?: () => void;
  minGap?: number;
  duration?: number;
  /** Reads the playing position (source seconds), or null when not playing. */
  getPlayhead?: () => number | null;
  playing?: boolean;
  label?: string;
  /**
   * Split mode: one marker instead of two handles. Tap or drag anywhere to place it. The part before
   * it is drawn in the normal colour, the part after it in the accent colour. It stays inside
   * selStart/selEnd (the clip's own cut points).
   */
  marker?: number;
  onMarker?: (t: number) => void;
  /**
   * Seek mode (read-only waveforms): tap or drag to pick a spot. A line follows the finger and
   * `onSeek` is called with the time (source seconds) when it's let go.
   */
  onSeek?: (t: number) => void;
}

const GRAB_PX = 30;

export default function Waveform({
  peaks,
  backdrop,
  viewStart,
  viewEnd,
  selStart,
  selEnd,
  height = 44,
  onChange,
  onDragStart,
  minGap = 0.1,
  duration,
  getPlayhead,
  playing,
  label,
  marker,
  onMarker,
  onSeek,
}: Props) {
  const { theme } = useTheme();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    which: "start" | "end" | "marker";
    delta: number;
  } | null>(null);
  const [width, setWidth] = useState(0);
  // Seek mode: where the finger is (source seconds) while it's down.
  const scrub = useRef<number | null>(null);
  const [scrubbing, setScrubbing] = useState(false);

  const span = Math.max(0.001, viewEnd - viewStart);
  const markerMode =
    marker !== undefined &&
    !!onMarker &&
    selStart !== undefined &&
    selEnd !== undefined;
  const interactive =
    markerMode ||
    (!!onChange && selStart !== undefined && selEnd !== undefined);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const g = c.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);

    const css = getComputedStyle(document.documentElement);
    // Colors come from the CSS variables in globals.css (the canvas can't use classes).
    const read = (name: string, fallback: string) =>
      css.getPropertyValue(name).trim() || fallback;
    const wave = read("--wave", "currentColor");
    const dim = read("--wave-dim", "currentColor");
    const second = read("--brand-alt", "currentColor");
    const onBrand = read("--brand-contrast", "#ffffff");
    const brand = read("--brand", "#ee6a1f");
    const halo = read("--surface", "#ffffff");
    const line = read("--fg", "#16142a");

    const mid = height / 2;
    if (backdrop?.length) {
      // Video: no bars. The part outside the cut points is darkened.
      if (selStart !== undefined && selEnd !== undefined) {
        const x0 = Math.min(
          width,
          Math.max(0, ((selStart - viewStart) / span) * width),
        );
        const x1 = Math.min(
          width,
          Math.max(0, ((selEnd - viewStart) / span) * width),
        );
        g.fillStyle = "rgba(0,0,0,0.62)";
        g.fillRect(0, 0, x0, height);
        g.fillRect(x1, 0, width - x1, height);
      }
    } else if (peaks && peaks.length > 0) {
      let max = 1;
      for (let i = 0; i < peaks.length; i++) if (peaks[i] > max) max = peaks[i];
      const step = 3;
      for (let x = 0; x < width; x += step) {
        const t0 = viewStart + (x / width) * span;
        const t1 = viewStart + ((x + step) / width) * span;
        const i0 = Math.max(0, Math.floor(t0 * PEAKS_PER_SECOND));
        const i1 = Math.min(
          peaks.length,
          Math.max(i0 + 1, Math.ceil(t1 * PEAKS_PER_SECOND)),
        );
        let p = 0;
        for (let i = i0; i < i1; i++) if (peaks[i] > p) p = peaks[i];
        const bh = Math.max(2, (p / max) * (height - 8));
        const inside =
          selStart === undefined ||
          selEnd === undefined ||
          (t0 >= selStart && t0 < selEnd);
        g.fillStyle =
          markerMode && inside
            ? t0 < marker!
              ? wave
              : second
            : inside
              ? wave
              : dim;
        g.beginPath();
        g.roundRect(x, mid - bh / 2, 2, bh, 1);
        g.fill();
      }
    } else {
      g.fillStyle = dim;
      g.fillRect(0, mid - 1, width, 2);
    }

    if (markerMode) {
      if (marker! >= viewStart - 0.001 && marker! <= viewEnd + 0.001) {
        const x = ((marker! - viewStart) / span) * width;
        // White halo + dark core so the line stands out on both light and dark waveforms (and over any bar color).
        g.fillStyle = halo;
        g.fillRect(x - 3.5, 0, 7, height);
        g.fillStyle = line;
        g.fillRect(x - 1.5, 0, 3, height);
        // Round handles at the top and bottom, with arrows to show the marker can be dragged sideways.
        for (const y of [13, height - 13]) {
          g.fillStyle = brand;
          g.strokeStyle = halo;
          g.lineWidth = 3;
          g.beginPath();
          g.arc(x, y, 9, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.strokeStyle = onBrand;
          g.lineWidth = 1.6;
          g.lineCap = "round";
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(x - 1.5, y - 3.5);
          g.lineTo(x - 5, y);
          g.lineTo(x - 1.5, y + 3.5);
          g.moveTo(x + 1.5, y - 3.5);
          g.lineTo(x + 5, y);
          g.lineTo(x + 1.5, y + 3.5);
          g.stroke();
        }
      }
    } else if (interactive) {
      for (const t of [selStart!, selEnd!]) {
        if (t < viewStart - 0.001 || t > viewEnd + 0.001) continue;
        const x = ((t - viewStart) / span) * width;
        g.fillStyle = onBrand;
        g.fillRect(x - 1, 0, 2, height);
        g.fillStyle = wave;
        g.strokeStyle = onBrand;
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(x - 8, mid - 16, 16, 32, 4);
        g.fill();
        g.stroke();
        g.fillStyle = onBrand;
        g.fillRect(x - 1, mid - 7, 2, 14);
      }
    }
  }, [
    peaks,
    backdrop?.length,
    width,
    height,
    viewStart,
    viewEnd,
    span,
    selStart,
    selEnd,
    interactive,
    markerMode,
    marker,
    theme,
  ]);

  // Moving playhead: updated directly on the element so the waveform isn't redrawn every frame.
  useEffect(() => {
    const el = head.current;
    if (!el) return;
    if (!scrubbing && (!playing || !getPlayhead)) {
      el.style.display = "none";
      return;
    }
    let raf = 0;
    const loop = () => {
      const t =
        scrub.current ?? (playing && getPlayhead ? getPlayhead() : null);
      if (t === null || t < viewStart || t > viewEnd) el.style.display = "none";
      else {
        el.style.display = "block";
        el.style.transform = `translateX(${((t - viewStart) / span) * width}px)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, scrubbing, getPlayhead, viewStart, viewEnd, span, width]);

  const timeAt = (clientX: number) => {
    const rect = wrap.current!.getBoundingClientRect();
    return (
      viewStart +
      Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * span
    );
  };

  const apply = (which: "start" | "end" | "marker", t: number) => {
    if (which === "marker") {
      onMarker!(Math.min(Math.max(t, selStart! + minGap), selEnd! - minGap));
      return;
    }
    const max = duration ?? viewEnd;
    if (which === "start")
      onChange!(Math.min(Math.max(0, t), selEnd! - minGap), selEnd!);
    else onChange!(selStart!, Math.max(Math.min(max, t), selStart! + minGap));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive) {
      if (!onSeek) return;
      scrub.current = timeAt(e.clientX);
      setScrubbing(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    const t = timeAt(e.clientX);
    if (markerMode) {
      drag.current = { which: "marker", delta: 0 };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      onDragStart?.();
      apply("marker", t);
      return;
    }
    const rect = wrap.current!.getBoundingClientRect();
    const px = (time: number) => ((time - viewStart) / span) * rect.width;
    const dStart = Math.abs(e.clientX - rect.left - px(selStart!));
    const dEnd = Math.abs(e.clientX - rect.left - px(selEnd!));
    const which: "start" | "end" = dStart <= dEnd ? "start" : "end";
    const near = Math.min(dStart, dEnd) <= GRAB_PX;
    drag.current = {
      which,
      delta: near ? (which === "start" ? selStart! : selEnd!) - t : 0,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onDragStart?.();
    apply(which, t + drag.current.delta);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (scrub.current !== null) {
      scrub.current = timeAt(e.clientX);
      return;
    }
    if (!drag.current) return;
    apply(drag.current.which, timeAt(e.clientX) + drag.current.delta);
  };

  const end = (e?: React.PointerEvent) => {
    drag.current = null;
    if (scrub.current !== null) {
      const t = timeAt(e ? e.clientX : 0);
      const cancelled = !e;
      scrub.current = null;
      setScrubbing(false);
      if (!cancelled) onSeek?.(t);
    }
  };

  return (
    <div
      ref={wrap}
      className={`relative w-full select-none overflow-hidden rounded-xl ${backdrop?.length ? "bg-black" : "bg-soft"}`}
      style={{
        height,
        // Seekable waveforms still let the page scroll up and down.
        touchAction: interactive ? "none" : onSeek ? "pan-y" : "auto",
        cursor: interactive ? "ew-resize" : onSeek ? "pointer" : undefined,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={() => end()}
      role={interactive ? "group" : "img"}
      aria-label={
        label ?? (backdrop?.length ? "Video timeline" : "Audio waveform")
      }
    >
      {backdrop?.length ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="flex h-full"
            style={{
              width: `${(Math.max(duration ?? viewEnd, span) / span) * 100}%`,
              transform: `translateX(-${(viewStart / Math.max(duration ?? viewEnd, span)) * 100}%)`,
            }}
          >
            {backdrop.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={src}
                alt=""
                draggable={false}
                className="h-full min-w-0 flex-1 object-cover"
              />
            ))}
          </div>
        </div>
      ) : null}
      <canvas
        ref={canvas}
        style={{ width: "100%", height }}
        className="relative block"
      />
      <div
        ref={head}
        className="pointer-events-none absolute left-0 top-0 h-full w-0.5 bg-fg shadow-[0_0_0_1.5px_var(--surface)]"
        style={{ display: "none", boxShadow: "0 0 6px rgba(0,0,0,.6)" }}
      />
    </div>
  );
}
