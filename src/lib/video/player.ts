import type { PlayItem, PlayPosition } from "@/lib/audio/player";
import { NO_FX, clipFilterCss, dissolveGain, fxAt, type EdgeFx } from "@/lib/video/fx";
import {
  colourKeyed,
  hasKeys,
  keyAdjust,
  keyFx,
  keyMask,
  keyVolume,
  keyed,
  maskKeyed,
} from "@/lib/video/keyframes";
import { maskCss } from "@/lib/video/mask";
import { clipSpeed } from "@/lib/clip";
import { pipFade, pipFileTime, pipLength, pipPose } from "@/lib/video/pip";
import { backgroundCss } from "@/lib/video/backdrop";
import { decodeBlob } from "@/lib/audio/decode";
import { getAudioBlob } from "@/lib/storage/file-store";
import type {
  AudioTrack,
  ClipAdjust,
  ClipCrop,
  ClipFilter,
  KeyTracks,
  LayerMask,
  Pip,
  VideoBackground,
} from "@/types";

type AudioCtor = new () => AudioContext;

/** How a clip's picture is turned and fitted. */
export interface Look {
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  fill?: boolean;
  /** The part of the picture that is kept, and the picture's width over height (needed to crop). */
  crop?: ClipCrop;
  aspect?: number;
  /** CSS filter text of the colour look. */
  filter?: string;
  /** Only the part inside this shape is shown. */
  mask?: LayerMask;
}

/** Waits for one event, or gives up after `ms`. Resolves to what happened. */
function waitFor(
  el: HTMLVideoElement,
  event: string,
  ms: number,
): Promise<"event" | "timeout" | "error"> {
  return new Promise((resolve) => {
    const finish = (r: "event" | "timeout" | "error") => {
      clearTimeout(timer);
      el.removeEventListener(event, onEvent);
      el.removeEventListener("error", onError);
      resolve(r);
    };
    const onEvent = () => finish("event");
    const onError = () => finish("error");
    const timer = setTimeout(() => finish("timeout"), ms);
    el.addEventListener(event, onEvent);
    el.addEventListener("error", onError);
  });
}

/**
 * Plays video clips one after another with the same cuts, volume and fades as the export. It has the same
 * methods as the audio PreviewPlayer, so the editor drives either one the same way.
 *
 * Two <video> elements take turns: while one plays, the next clip is already loaded and waiting in the
 * other, so clips join without a gap. The picture is shown by whichever <VideoStage> is on screen.
 */
export class VideoPlayer {
  playing = false;

  private listeners = new Set<() => void>();
  private els: HTMLVideoElement[] = [];
  private gains = new Map<HTMLVideoElement, GainNode>();
  private ctx: AudioContext | null = null;
  private stages: HTMLElement[] = [];
  private urls = new Map<string, Promise<string>>();
  private queue: PlayItem[] = [];
  private before: number[] = [];
  private qi = 0;
  private cur = 0;
  private run = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private preloading: Promise<void> = Promise.resolve();
  private raf = 0;
  /** What each element is showing, so the turn and a transition can be put together into one transform. */
  private shown = new WeakMap<HTMLVideoElement, { look?: Look; fx: EdgeFx }>();
  private advancing = false;
  /** During a cross-dissolve: the clip that is going out, still playing under the one that is coming in. */
  private ghost: { el: HTMLVideoElement; item: PlayItem } | null = null;
  /** Music and voice-overs that play along with the clips. Set before `play`. */
  private tracks: AudioTrack[] = [];
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private voices: Array<{ src: AudioBufferSourceNode; gain: GainNode }> = [];

  /** Videos on top of the main one, and the <video> element each one is shown in (given by the PipLayer). */
  private pips: Pip[] = [];
  private pipEls = new Map<string, HTMLVideoElement | HTMLImageElement>();

  /** The videos on top of the main one, from now on. */
  setPips(pips: Pip[] | undefined) {
    this.pips = pips ?? [];
    this.syncPips(this.lastT, this.playing);
  }

  /** Where the video was last put (so a change of the list can be shown at the right moment). */
  private lastT = 0;

  /** The PipLayer hands over the element a pip is shown in (null when it goes away). */
  registerPip(
    id: string,
    fileId: string,
    el: HTMLVideoElement | HTMLImageElement | null,
  ) {
    if (!el) {
      this.pipEls.delete(id);
      return;
    }
    if (this.pipEls.get(id) === el) return;
    this.pipEls.set(id, el);
    if (el instanceof HTMLVideoElement) {
      el.playsInline = true;
      el.preload = "auto";
      el.muted = true;
    }
    void this.url(fileId)
      .then((u) => {
        if (this.pipEls.get(id) === el && el.dataset.fid !== fileId) {
          el.dataset.fid = fileId;
          el.src = u;
          this.syncPips(this.lastT, this.playing);
        }
      })
      .catch(() => {});
  }

  /**
   * Puts every video on top at the right moment of the main video: shown and playing while `t` is inside it,
   * hidden otherwise. When paused, it only shows the frame for `t`.
   */
  syncPips(t: number, playing: boolean) {
    this.lastT = t;
    for (const pip of this.pips) {
      const el = this.pipEls.get(pip.id);
      if (!el) continue;
      const active = t >= pip.at - 1e-3 && t < pip.at + pipLength(pip);
      const win = el.closest<HTMLElement>("[data-pip-window]");
      if (win) win.style.visibility = active ? "visible" : "hidden";
      const host = el.closest<HTMLElement>("[data-pip-host]");
      if (host) this.posePip(host, pip, t, playing);
      // A picture only needs showing, hiding and posing.
      if (!(el instanceof HTMLVideoElement)) continue;
      if (!active) {
        if (!el.paused) el.pause();
        continue;
      }
      const want = pipFileTime(pip, t);
      const speed = clipSpeed(pip);
      const r = t - pip.at;
      const loud = keyVolume(pip.kf, r, pip.volume) * pipFade(pip, r);
      el.muted = pip.volume === 0;
      el.volume = Math.min(1, Math.max(0, loud));
      if (playing) {
        if (el.paused) {
          if (el.readyState > 0) el.currentTime = want;
          this.pipRate(el, speed, speed);
          void el.play().catch(() => {});
        } else if (!el.seeking) {
          // Small differences are fixed by playing a little faster or slower (no jump in the picture or the
          // sound); only a big one is fixed by jumping.
          const drift = el.currentTime - want;
          if (Math.abs(drift) > speed) el.currentTime = want;
          else if (Math.abs(drift) > 0.08 * speed)
            this.pipRate(
              el,
              speed,
              speed * Math.min(1.15, Math.max(0.85, 1 - (drift / speed) * 0.6)),
            );
          else if (el.playbackRate !== speed) this.pipRate(el, speed, speed);
        }
      } else {
        if (!el.paused) el.pause();
        if (el.readyState > 0 && Math.abs(el.currentTime - want) > 0.03)
          el.currentTime = want;
      }
    }
  }

  /** Plays a window at `rate`. Like a clip, the pitch follows only a speed that was chosen. */
  private pipRate(el: HTMLVideoElement, speed: number, rate: number) {
    this.rate(el, rate);
    if (speed === 1) el.preservesPitch = true;
  }

  /** The fade and the appear / disappear movement of a window at this moment. */
  private posePip(host: HTMLElement, pip: Pip, t: number, playing: boolean) {
    // The one being edited stays fully visible while paused, so it can be seen and placed.
    const still = !playing && host.dataset.still === "true";
    const posed = pipPose(pip, t, still);
    const { pose, spin } = posed;
    const alpha = still ? 1 : posed.alpha;
    host.style.opacity = alpha < 0.999 ? String(alpha) : "";
    const box = host.closest<HTMLElement>("[data-pip-frame]");
    const moved =
      pose &&
      (pose.scale !== 1 || pose.dx !== 0 || pose.dy !== 0 || spin !== 0);
    host.style.transform =
      moved && box
        ? `translate(${pose.dx * box.clientWidth}px, ${pose.dy * box.clientHeight}px) scale(${pose.scale}) rotate(${spin}deg)`
        : "";
    if (colourKeyed(pip.kf) || maskKeyed(pip.kf)) {
      const look = host.querySelector<HTMLElement>("[data-pip-look]");
      if (look && colourKeyed(pip.kf))
        look.style.filter =
          clipFilterCss({
            filter: pip.filter,
            adjust: keyAdjust(pip.kf, t - pip.at, pip.adjust),
          }) || "";
      if (look && maskKeyed(pip.kf)) {
        const w = Math.max(1, look.clientWidth);
        const h = Math.max(1, look.clientHeight);
        const url = maskCss(keyMask(pip.kf, t - pip.at, pip.mask), w, h) ?? "";
        look.style.maskImage = url;
        look.style.webkitMaskImage = url;
      }
    }
  }

  /** Puts the windows right again after something about them changed on screen. */
  refreshPips() {
    this.syncPips(this.lastT, this.playing);
  }

  private pausePips() {
    for (const el of this.pipEls.values())
      if (el instanceof HTMLVideoElement && !el.paused) el.pause();
  }

  /** The music and voice-overs to play with the clips from now on. */
  setTracks(tracks: AudioTrack[] | undefined) {
    this.tracks = tracks ?? [];
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  /* ------------------------------ screen ------------------------------ */

  /** Holds the two video elements. A clip's mask goes here, so the bars behind them are left alone. */
  private picFrame: HTMLDivElement | null = null;

  private ensure() {
    if (this.els.length) return;
    this.picFrame = document.createElement("div");
    Object.assign(this.picFrame.style, {
      position: "absolute",
      inset: "0",
    });
    const w = window as unknown as {
      AudioContext?: AudioCtor;
      webkitAudioContext?: AudioCtor;
    };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    try {
      this.ctx = Ctor ? new Ctor() : null;
    } catch {
      this.ctx = null;
    }
    for (let i = 0; i < 2; i++) {
      const el = document.createElement("video");
      el.playsInline = true;
      el.preload = "auto";
      el.setAttribute("playsinline", "");
      Object.assign(el.style, {
        position: "absolute",
        background: this.backdrop ? "transparent" : "#000",
        opacity: i === 0 ? "1" : "0",
      });
      this.look(el);
      this.rate(el, 1);
      if (this.ctx) {
        try {
          // Routing the sound through Web Audio allows volume above 100% and smooth fades.
          const gain = this.ctx.createGain();
          this.ctx.createMediaElementSource(el).connect(gain);
          gain.connect(this.ctx.destination);
          this.gains.set(el, gain);
        } catch {
          /* falls back to the element's own volume */
        }
      }
      this.els.push(el);
    }
  }

  /**
   * Turns and fits the picture of one element. The stage is a size container, so a clip turned a quarter turn
   * is given the stage's height as its width (and the other way round) before it is rotated into place.
   */
  private look(el: HTMLVideoElement, l?: Look, fx: EdgeFx = NO_FX) {
    const turn = l?.rotate ?? 0;
    // The mask covers the whole picture, turned and cropped or not, so it is laid on the frame that holds the
    // video elements rather than on one of them. Only the picture being shown sets it.
    const holder = this.picFrame;
    if (holder && el === this.els[this.cur]) {
      const url = l?.mask
        ? (maskCss(
            l.mask,
            Math.max(1, Math.round(holder.clientWidth || 640)),
            Math.max(1, Math.round(holder.clientHeight || 360)),
          ) ?? "")
        : "";
      Object.assign(holder.style, {
        maskImage: url,
        WebkitMaskImage: url,
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      });
    }
    const sideways = turn === 90 || turn === 270;
    this.shown.set(el, { look: l, fx });
    const c = l?.crop;
    if (c && l?.aspect) {
      // Cropped: the whole picture is made big enough that the kept part fits (or fills) the stage, the kept part
      // is centred, and the rest is cut away. Turning and mirroring happen around the kept part's centre.
      const boxW = sideways ? "100cqh" : "100cqw";
      const boxH = sideways ? "100cqw" : "100cqh";
      const cx = (c.x + c.w / 2) * 100;
      const cy = (c.y + c.h / 2) * 100;
      Object.assign(el.style, {
        left: "50%",
        top: "50%",
        width: `${l.fill ? "max" : "min"}(calc(${boxW} / ${c.w}), calc(${boxH} * ${l.aspect / c.h}))`,
        height: "auto",
        aspectRatio: String(l.aspect),
        objectFit: "fill",
        clipPath: `inset(${c.y * 100}% ${(1 - c.x - c.w) * 100}% ${(1 - c.y - c.h) * 100}% ${c.x * 100}%${roundOf(c, l.aspect)})`,
        transformOrigin: `${cx}% ${cy}%`,
        filter: l.filter ?? "",
        transform: `translate(calc(-${cx}% + ${fx.dx * 100}cqw), calc(-${cy}% + ${(fx.dy ?? 0) * 100}cqh)) scale(${fx.scale}) scaleX(${l.flip ? -1 : 1}) rotate(${turn + (fx.spin ?? 0)}deg)`,
      });
      return;
    }
    Object.assign(el.style, {
      aspectRatio: "",
      clipPath: "",
      transformOrigin: "",
      left: "50%",
      top: "50%",
      width: sideways ? "100cqh" : "100%",
      height: sideways ? "100cqw" : "100%",
      objectFit: l?.fill ? "cover" : "contain",
      filter: l?.filter ?? "",
      // The transition moves and scales the picture on screen, after it has been turned.
      transform: `translate(calc(-50% + ${fx.dx * 100}cqw), calc(-50% + ${(fx.dy ?? 0) * 100}cqh)) scale(${fx.scale}) scaleX(${l?.flip ? -1 : 1}) rotate(${turn + (fx.spin ?? 0)}deg)`,
    });
  }

  /** Changes the look of the picture on screen right now (for sliders that are being dragged). */
  /**
   * Shows a clip's keyframes at one moment while they are being set, without playing. `r` is seconds from the
   * start of the clip.
   */
  previewKeys(
    kf: KeyTracks | undefined,
    r: number,
    colour?: { filter?: ClipFilter; adjust?: ClipAdjust },
  ) {
    const el = this.els[this.cur];
    if (!el) return;
    const was = this.shown.get(el)?.look;
    const fx = keyFx(NO_FX, kf, r);
    el.style.opacity = String(fx.alpha);
    let look = was;
    if (was && colour && colourKeyed(kf))
      look = {
        ...look,
        filter:
          clipFilterCss({
            filter: colour.filter,
            adjust: keyAdjust(kf, r, colour.adjust),
          }) || undefined,
      };
    if (was && maskKeyed(kf))
      look = { ...look, mask: keyMask(kf, r, was.mask) };
    this.look(el, look, fx);
  }

  relook(l: Look) {
    const el = this.els[this.cur];
    if (el) this.look(el, l, this.shown.get(el)?.fx ?? NO_FX);
  }

  /** Playing speed. The pitch follows the speed, the same as in the exported video. */
  private rate(el: HTMLVideoElement, speed: number) {
    el.playbackRate = speed;
    const e = el as HTMLVideoElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    e.preservesPitch = false;
    e.webkitPreservesPitch = false;
  }

  /* ----------------------- blurred background (instead of black bars) ----------------------- */

  /** The thing behind the pictures: a canvas for the blurred copy, a plain element for a colour or a blend. */
  private backdrop: HTMLElement | null = null;
  private backdropRaf = 0;
  /** What the backdrop is showing now, so the same choice is not built twice. */
  private backdropKind: VideoBackground | null = null;

  /**
   * What fills the bars around a picture that does not fill the stage: nothing (black), a dark blurred copy of
   * the picture, a plain colour, or one of the ready-made blends. The blurred copy is a small canvas redrawn every
   * screen frame; a colour or a blend is a plain element, which costs nothing and resizes by itself.
   */
  setBackdrop(background: VideoBackground | undefined) {
    const want = background ?? null;
    if (this.backdropKind === want) return;
    this.backdropKind = want;
    cancelAnimationFrame(this.backdropRaf);
    this.backdrop?.remove();
    this.backdrop = null;
    // The pictures are black by themselves; with anything behind them they must let it show through the bars.
    for (const e of this.els)
      e.style.background = want === null ? "#000" : "transparent";
    if (want === null) return;
    if (want === "blur") {
      const canvas = document.createElement("canvas");
      Object.assign(canvas.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        // Blown up a little so the blurred edge is outside the stage.
        transform: "scale(1.25)",
        filter: "blur(10px) brightness(0.6)",
      });
      this.backdrop = canvas;
      this.place();
      const draw = () => {
        this.drawBackdrop();
        this.backdropRaf = requestAnimationFrame(draw);
      };
      draw();
      return;
    }
    const box = document.createElement("div");
    Object.assign(box.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      background: backgroundCss(want),
    });
    this.backdrop = box;
    this.place();
  }

  private drawBackdrop() {
    const canvas =
      this.backdrop instanceof HTMLCanvasElement ? this.backdrop : null;
    const el = this.els[this.cur];
    const stage = canvas?.parentElement;
    if (!canvas || !el || !stage) return;
    const W = 64;
    const H = Math.max(
      8,
      Math.round((W * stage.clientHeight) / Math.max(1, stage.clientWidth)),
    );
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, W, H);
    const vw = el.videoWidth;
    const vh = el.videoHeight;
    const look = this.shown.get(el)?.look;
    // A picture that fills the stage has no bars to fill.
    if (!vw || !vh || el.readyState < 2 || look?.fill) return;
    const c = look?.crop;
    const sx = c ? c.x * vw : 0;
    const sy = c ? c.y * vh : 0;
    const sw = c ? c.w * vw : vw;
    const sh = c ? c.h * vh : vh;
    const sideways = look?.rotate === 90 || look?.rotate === 270;
    const k = Math.max(W / (sideways ? sh : sw), H / (sideways ? sw : sh));
    g.save();
    g.translate(W / 2, H / 2);
    g.scale(look?.flip ? -1 : 1, 1);
    g.rotate(((look?.rotate ?? 0) * Math.PI) / 180);
    g.drawImage(
      el,
      sx,
      sy,
      sw,
      sh,
      (-sw * k) / 2,
      (-sh * k) / 2,
      sw * k,
      sh * k,
    );
    g.restore();
    canvas.style.opacity = el.style.opacity || "1";
  }

  /** Shows the picture inside `container`. The newest container wins; when it goes away the previous one takes over. */
  attach(container: HTMLElement): () => void {
    this.ensure();
    this.stages.push(container);
    this.place();
    return () => {
      this.stages = this.stages.filter((s) => s !== container);
      this.place();
    };
  }

  private place() {
    const top = this.stages[this.stages.length - 1];
    if (!top) return;
    // The blurred background goes first, so the pictures are drawn over it.
    if (this.backdrop && this.backdrop.parentElement !== top)
      top.insertBefore(this.backdrop, top.firstChild);
    const holder = this.picFrame;
    if (holder) {
      if (holder.parentElement !== top) top.appendChild(holder);
      for (const el of this.els)
        if (el.parentElement !== holder) holder.appendChild(el);
      return;
    }
    for (const el of this.els)
      if (el.parentElement !== top) top.appendChild(el);
  }

  private show(el: HTMLVideoElement) {
    for (const e of this.els) {
      e.style.opacity = e === el ? "1" : "0";
      e.style.zIndex = "";
    }
  }

  /* ------------------------------ loading ----------------------------- */

  /** A link to a stored video, for showing one still picture of it somewhere else (the crop page). */
  fileUrl(fileId: string): Promise<string> {
    return this.url(fileId);
  }

  private url(fileId: string): Promise<string> {
    let p = this.urls.get(fileId);
    if (!p) {
      p = getAudioBlob(fileId).then((b) => URL.createObjectURL(b));
      p.catch(() => this.urls.delete(fileId));
      this.urls.set(fileId, p);
    }
    return p;
  }

  private bufferOf(fileId: string): Promise<AudioBuffer> {
    let p = this.buffers.get(fileId);
    if (!p) {
      p = getAudioBlob(fileId).then((b) => decodeBlob(b));
      p.catch(() => this.buffers.delete(fileId));
      this.buffers.set(fileId, p);
    }
    return p;
  }

  /** Tracks that still have something to play from `from` seconds on. */
  private tracksFrom(from: number) {
    return this.tracks.filter(
      (t) => t.end - t.start > 0.01 && t.at + (t.end - t.start) > from + 0.01,
    );
  }

  /** Decodes the music that will be needed, so it can start at the same moment as the picture. */
  private async warmTracks(from: number) {
    await Promise.all(
      this.tracksFrom(from).map((t) => this.bufferOf(t.fileId).catch(() => {})),
    );
  }

  /** Starts every music track that overlaps the playing part. `from` is the video time that is playing now. */
  private async startTracks(from: number, run: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const base = ctx.currentTime;
    for (const t of this.tracksFrom(from)) {
      let buf: AudioBuffer;
      try {
        buf = await this.bufferOf(t.fileId);
      } catch {
        continue;
      }
      if (run !== this.run) return;
      const len = t.end - t.start;
      const fi = Math.min(t.fadeIn, len / 2);
      const fo = Math.min(t.fadeOut, len / 2);
      let when = base + (t.at - from);
      let o0 = 0; // seconds into the track where it starts
      const now = ctx.currentTime;
      if (when < now) {
        o0 = now - when;
        when = now;
      }
      if (o0 >= len) continue;
      const vol = Math.max(0, t.volume);
      const at0 = (o: number) => {
        let v = vol;
        if (fi > 0) v *= Math.min(1, o / fi);
        if (fo > 0) v *= Math.min(1, (len - o) / fo);
        return v;
      };
      const gain = ctx.createGain();
      if (keyed(t.kf, "volume")) {
        // Keyframed loudness: the whole shape is handed to the sound engine, sampled often enough to be smooth.
        const span = len - o0;
        const n = Math.max(2, Math.min(4096, Math.round(span * 40)));
        const curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const o = o0 + (span * i) / (n - 1);
          let v = Math.max(0, keyVolume(t.kf, o, t.volume));
          if (fi > 0) v *= Math.min(1, o / fi);
          if (fo > 0) v *= Math.min(1, (len - o) / fo);
          curve[i] = v;
        }
        gain.gain.setValueCurveAtTime(curve, when, span);
      } else {
        gain.gain.setValueAtTime(at0(o0), when);
        if (fi > 0 && o0 < fi)
          gain.gain.linearRampToValueAtTime(vol, when + fi - o0);
        if (fo > 0) {
          if (o0 < len - fo) gain.gain.setValueAtTime(vol, when + len - fo - o0);
          gain.gain.linearRampToValueAtTime(0, when + len - o0);
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(when, t.start + o0, len - o0);
      this.voices.push({ src, gain });
    }
  }

  private stopTracks() {
    for (const v of this.voices) {
      try {
        v.src.stop();
      } catch {
        /* already stopped */
      }
      v.src.disconnect();
      v.gain.disconnect();
    }
    this.voices = [];
  }

  /** Drops a file (call after its clip is removed). */
  forget(fileId: string) {
    this.buffers.delete(fileId);
    const p = this.urls.get(fileId);
    this.urls.delete(fileId);
    for (const el of this.els) {
      if (el.dataset.fid === fileId) {
        el.pause();
        el.removeAttribute("src");
        el.load();
        delete el.dataset.fid;
      }
    }
    void p?.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  }

  /** Gets a video element ready at `at` seconds (loaded and on the right frame), paused. */
  private async load(el: HTMLVideoElement, fileId: string, at: number) {
    const url = await this.url(fileId);
    if (el.dataset.fid !== fileId) {
      el.dataset.fid = fileId;
      el.src = url;
      const r = await waitFor(el, "loadeddata", 10_000);
      if (r !== "event") throw new Error("This video can't be played here.");
    }
    if (Math.abs(el.currentTime - at) > 0.05) {
      const seeked = waitFor(el, "seeked", 4000);
      el.currentTime = at;
      await seeked;
    }
  }

  /** Gets an element ready for one clip: its file, picture turn, speed and first frame. */
  private async prepare(el: HTMLVideoElement, item: PlayItem, at: number) {
    this.look(el, item);
    this.rate(el, item.speed ?? 1);
    await this.load(el, item.fileId, at);
  }

  private setGain(el: HTMLVideoElement, item: PlayItem, t: number) {
    const sp = item.speed ?? 1;
    const length = Math.max(0.01, (item.end - item.start) / sp);
    const fadeIn = Math.min(item.fadeIn, length / 2);
    const fadeOut = Math.min(item.fadeOut, length / 2);
    // A keyframed loudness takes the place of the clip's own setting; the fades still apply on top.
    const r = (t - item.start) / sp;
    let v = keyVolume(item.kf, r, item.volume);
    if (fadeIn > 0)
      v *= Math.min(1, Math.max(0, (t - item.start) / sp / fadeIn));
    if (fadeOut > 0)
      v *= Math.min(1, Math.max(0, (item.end - t) / sp / fadeOut));
    // In a cross-dissolve the clip going out gets quieter while the one coming in gets louder.
    const di = item.dissolveIn;
    if (di && di.overlap > 0)
      v *= dissolveGain(Math.max(0, (t - item.start) / sp) / di.overlap);
    const dout = item.dissolveOut;
    if (dout && dout.overlap > 0)
      v *= dissolveGain(Math.max(0, (item.end - t) / sp) / dout.overlap);
    const gain = this.gains.get(el);
    if (gain) gain.gain.value = v;
    else el.volume = Math.min(1, v);
  }

  /* ----------------------------- playing ----------------------------- */

  /** Shows a still frame (no sound, no playing). Used to show the picture when nothing is playing. */
  async preview(
    fileId: string,
    at: number,
    look?: Look,
    /** Inside a cross-dissolve: the clip that is going out (still under the picture, which is only partly there). */
    under?: { fileId: string; at: number; look?: Look; alpha: number },
    /** The clip's keyframes and how far the playhead is into it, so a still picture shows them too. */
    keys?: {
      kf?: KeyTracks;
      r: number;
      filter?: ClipFilter;
      adjust?: ClipAdjust;
    },
  ): Promise<void> {
    this.stop();
    const run = ++this.run;
    this.ensure();
    this.place();
    const el = this.els[this.cur];
    const fx = keys ? keyFx(NO_FX, keys.kf, keys.r) : NO_FX;
    const shown =
      keys && look && colourKeyed(keys.kf)
        ? {
            ...look,
            filter:
              clipFilterCss({
                filter: keys.filter,
                adjust: keyAdjust(keys.kf, keys.r, keys.adjust),
              }) || undefined,
          }
        : look;
    this.look(el, shown, fx);
    this.rate(el, 1);
    await this.load(el, fileId, at).catch(() => {});
    if (!under) {
      if (run === this.run) {
        this.show(el);
        if (fx.alpha < 1) el.style.opacity = String(fx.alpha);
      }
      return;
    }
    const back = this.els[1 - this.cur];
    this.look(back, under.look);
    this.rate(back, 1);
    await this.load(back, under.fileId, under.at).catch(() => {});
    if (run !== this.run) return;
    back.style.opacity = "1";
    back.style.zIndex = "1";
    el.style.opacity = String(under.alpha * fx.alpha);
    el.style.zIndex = "2";
  }

  /** Plays from the start, or from `from` seconds into the whole mix (to resume and to seek). */
  async play(items: PlayItem[], from = 0): Promise<void> {
    this.stop();
    const run = ++this.run;
    const list: PlayItem[] = [];
    const before: number[] = [];
    let skip = Math.max(0, from);
    let at = Math.max(0, from);
    let lostUnder = false; // the clip before was skipped, so there is nothing for a dissolve to fade in over
    for (const item of items) {
      const sp = item.speed ?? 1;
      const length = (item.end - item.start) / sp;
      if (length <= 0.01) continue;
      // A clip is in charge of its length less what the next clip starts over (a cross-dissolve).
      const slot = length - (item.dissolveOut?.overlap ?? 0);
      if (skip >= slot) {
        skip -= slot;
        lostUnder = true;
        continue;
      }
      const base = lostUnder ? { ...item, dissolveIn: undefined } : item;
      lostUnder = false;
      list.push(
        skip > 0 ? { ...base, start: base.start + skip * sp, fadeIn: 0 } : base,
      );
      before.push(at);
      at += slot - skip;
      skip = 0;
    }
    if (list.length === 0) return;

    this.ensure();
    this.place();
    await this.ctx?.resume().catch(() => {});
    const el = this.els[this.cur];
    await this.prepare(el, list[0], list[0].start);
    await this.warmTracks(from);
    if (run !== this.run) return;

    this.queue = list;
    this.before = before;
    this.qi = 0;
    this.show(el);
    this.setGain(el, list[0], list[0].start);
    try {
      await el.play();
    } catch (err) {
      if (run === this.run) this.stop();
      throw err;
    }
    if (run !== this.run) {
      el.pause();
      return;
    }
    this.playing = true;
    this.syncPips(Math.max(0, from), true);
    void this.startTracks(Math.max(0, from), run);
    this.emit();
    this.preloadNext();
    this.timer = setInterval(() => this.tick(run), 40);
    this.raf = requestAnimationFrame(() => this.frame(run));
  }

  /** Puts a clip's transition effect (and fade) on the picture of `el`. */
  private styleFx(el: HTMLVideoElement, item: PlayItem) {
    const sp = item.speed ?? 1;
    const r = (el.currentTime - item.start) / sp;
    const length = (item.end - item.start) / sp;
    const fx = keyFx(fxAt(item, r, length), item.kf, r);
    el.style.opacity = String(fx.alpha);
    const was = this.shown.get(el)?.look;
    // A keyframed colour has to be worked out again for this very moment.
    let look = was;
    if (was && colourKeyed(item.kf))
      look = {
        ...look,
        filter:
          clipFilterCss({
            filter: item.filterId,
            adjust: keyAdjust(item.kf, r, item.adjust),
          }) || undefined,
      };
    if (was && maskKeyed(item.kf))
      look = { ...look, mask: keyMask(item.kf, r, item.mask) };
    this.look(el, look, fx);
  }

  /** Every screen frame: puts the transition effect on the picture that is playing. */
  private frame(run: number) {
    if (run !== this.run || !this.playing) return;
    const el = this.els[this.cur];
    const item = this.queue[this.qi];
    if (this.pips.length) {
      const pos = this.getPosition();
      if (pos) this.syncPips(pos.elapsed, true);
    }
    if (
      el &&
      item &&
      (item.fxIn ||
        item.fxOut ||
        item.dissolveIn ||
        item.fadeIn > 0 ||
        item.fadeOut > 0 ||
        hasKeys(item.kf))
    )
      this.styleFx(el, item);
    const ghost = this.ghost;
    if (ghost) {
      this.styleFx(ghost.el, ghost.item);
      this.setGain(ghost.el, ghost.item, ghost.el.currentTime);
      if (el && item) this.setGain(el, item, el.currentTime);
    }
    this.raf = requestAnimationFrame(() => this.frame(run));
  }

  private preloadNext() {
    const next = this.queue[this.qi + 1];
    const other = this.els[1 - this.cur];
    if (!next) return;
    this.preloading = this.prepare(other, next, next.start).catch(() => {});
  }

  private tick(run: number) {
    if (run !== this.run) return;
    const ghost = this.ghost;
    if (ghost) {
      // The clip that went out under the new one: stopped when it reaches its end.
      const t = ghost.el.currentTime;
      if (
        t >= ghost.item.end - 0.04 * (ghost.item.speed ?? 1) ||
        ghost.el.ended
      ) {
        ghost.el.pause();
        ghost.el.style.opacity = "0";
        this.ghost = null;
        this.preloadNext();
      }
    }
    if (this.advancing) return;
    const el = this.els[this.cur];
    const item = this.queue[this.qi];
    if (!item) return;
    const t = el.currentTime;
    this.setGain(el, item, t);
    const sp = item.speed ?? 1;
    const overlap = item.dissolveOut?.overlap ?? 0;
    if (
      overlap > 0 &&
      !this.ghost &&
      this.queue[this.qi + 1] &&
      t >= item.end - overlap * sp
    ) {
      void this.overlapNext(run);
      return;
    }
    if (t >= item.end - 0.04 * sp || el.ended) void this.advance(run);
  }

  /** A cross-dissolve begins: the next clip starts playing over the end of this one, which keeps playing. */
  private async overlapNext(run: number) {
    this.advancing = true;
    try {
      const next = this.queue[this.qi + 1];
      await this.preloading;
      if (run !== this.run || !next) return;
      const old = this.els[this.cur];
      const other = this.els[1 - this.cur];
      this.ghost = { el: old, item: this.queue[this.qi] };
      this.qi++;
      this.cur = 1 - this.cur;
      old.style.zIndex = "1";
      other.style.zIndex = "2";
      other.style.opacity = "0"; // the dissolve raises it, every screen frame
      this.setGain(other, next, next.start);
      await other.play().catch(() => {});
    } finally {
      this.advancing = false;
    }
  }

  private async advance(run: number) {
    this.advancing = true;
    try {
      const next = this.queue[this.qi + 1];
      if (!next) {
        if (run === this.run) this.stop();
        return;
      }
      await this.preloading;
      if (run !== this.run) return;
      const old = this.els[this.cur];
      const other = this.els[1 - this.cur];
      this.qi++;
      this.cur = 1 - this.cur;
      this.show(other);
      this.setGain(other, next, next.start);
      await other.play().catch(() => {});
      old.pause();
      if (run === this.run) this.preloadNext();
    } finally {
      this.advancing = false;
    }
  }

  stop() {
    this.run++;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    cancelAnimationFrame(this.raf);
    this.stopTracks();
    this.pausePips();
    for (const el of this.els) {
      el.pause();
      // A transition caught half way is put back to normal, so a paused picture is never faded or shifted.
      const st = this.shown.get(el);
      if (st && st.fx !== NO_FX) this.look(el, st.look);
    }
    const shownEl = this.els[this.cur];
    if (shownEl && shownEl.style.opacity !== "0") shownEl.style.opacity = "1";
    this.advancing = false;
    this.ghost = null;
    for (const e of this.els) e.style.zIndex = "";
    const was = this.playing;
    this.playing = false;
    if (was) this.emit();
  }

  getPosition(): PlayPosition | null {
    if (!this.playing) return null;
    const item = this.queue[this.qi];
    if (!item) return null;
    const t = Math.min(
      Math.max(this.els[this.cur].currentTime, item.start),
      item.end,
    );
    return {
      key: item.key,
      sourceTime: t,
      elapsed: this.before[this.qi] + (t - item.start) / (item.speed ?? 1),
    };
  }

  dispose() {
    this.stop();
    this.setBackdrop(undefined);
    for (const el of this.els) {
      el.removeAttribute("src");
      el.load();
      el.remove();
    }
    for (const p of this.urls.values())
      void p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
    this.urls.clear();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.els = [];
    this.gains.clear();
    this.buffers.clear();
    this.pipEls.clear();
    this.stages = [];
  }
}

/**
 * The rounded corners of a crop, as the `round` part of a clip-path inset(). The radius is the same number of
 * pixels across and down (half the kept part's shorter side times `round`); as shares of the whole picture
 * that is a different percentage for width and height. `aspect` is the whole picture's width over height.
 */
function roundOf(c: ClipCrop, aspect: number) {
  if (!c.round) return "";
  const short = Math.min(c.w * aspect, c.h); // the kept part's shorter side, in picture heights
  const r = (c.round * short) / 2;
  return ` round ${((r / aspect) * 100).toFixed(3)}% / ${(r * 100).toFixed(3)}%`;
}
