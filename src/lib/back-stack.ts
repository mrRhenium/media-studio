"use client";

import { useEffect, useRef } from "react";

/*
 * BACK BUTTON (phone Back, browser Back, Escape): one shared stack of things that Back closes.
 *
 * Every open popup, drawer and full page is a "layer" and owns one browser-history step, so Back
 * closes only the top one instead of leaving the screen (or closing the installed app). Popups and
 * drawers from Ant Design are found by themselves (nothing to add to them); pages and screens use
 * useBackLayer.
 *
 * A step is only added right after a tap. Android Chrome skips history steps that a page adds
 * without a tap, which made Back jump past them and close the app. A layer that opens without a
 * tap (say, a popup at the end of an export) gets its step at the next tap; until then Back still
 * closes it, using the step under it.
 */

type Layer = { onBack: () => void };

/** Bottom → top. */
const layers: Layer[] = [];
/** How many layers, from the bottom, own a history step. Their steps are numbered 1..armed. */
let armed = 0;
/** History moves we make ourselves, which are not a Back press. */
let ignore = 0;
let afterIgnore: (() => void) | null = null;
/** Set while leaving a page: popups still on screen are not counted until they are gone. */
let suspended = false;
let started = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
/** True once a screen was opened from inside the app, so Back can return to it. */
let inAppNav = false;

const KEY = "__backStep";

const depth = (): number => {
  const v = (window.history.state as Record<string, unknown> | null)?.[KEY];
  return typeof v === "number" ? v : 0;
};

/** Right after a tap (or when the browser can't tell). */
const tapped = () => {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } })
    .userActivation;
  return ua ? ua.isActive : true;
};

/** Gives every open layer its history step (only right after a tap; see above). */
function arm() {
  while (armed < layers.length) {
    // A step that is still there (about to be taken back, or reached by going back): use it.
    if (depth() > armed) {
      armed++;
      continue;
    }
    if (!tapped()) return;
    window.history.pushState(
      { ...(window.history.state ?? {}), [KEY]: armed + 1 },
      "",
    );
    armed++;
  }
}

/** Takes back the steps of layers that closed (on the next tick, so a layer opening right away can reuse one). */
function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const d = depth();
    if (d > armed) {
      ignore++;
      window.history.go(armed - d);
    }
  }, 0);
}

function addLayer(layer: Layer) {
  layers.push(layer);
  arm();
}

function removeLayer(layer: Layer) {
  const i = layers.indexOf(layer);
  if (i < 0) return;
  layers.splice(i, 1);
  if (i < armed) {
    armed--;
    scheduleFlush();
  }
}

function onPop() {
  if (ignore > 0) {
    ignore--;
    const next = afterIgnore;
    afterIgnore = null;
    if (next) setTimeout(next, 0);
    return;
  }
  const d = depth();
  if (d > armed) {
    // Back to a screen that was left with a popup open: once its own layers have taken their steps,
    // take back the ones nothing owns any more (else they cost a Back press that does nothing).
    setTimeout(scheduleFlush, 400);
    return;
  }
  if (d === armed) return;
  const presses = armed - d;
  armed = d;
  // Back closes the top layer (it may ask first and stay; it gets its step again at the next tap).
  for (let k = 0; k < presses; k++) layers[layers.length - 1 - k]?.onBack();
}

/* ----------------------- Ant Design popups and drawers ----------------------- */

const domLayers = new Map<Element, Layer>();

function openOverlays(): Element[] {
  return [...document.querySelectorAll(".ant-modal-wrap, .ant-drawer")].filter(
    (el) =>
      el.classList.contains("ant-drawer")
        ? el.classList.contains("ant-drawer-open")
        : getComputedStyle(el).display !== "none",
  );
}

/** True while an Ant Design popup or drawer is open (it handles Escape itself). */
export const overlayOpen = () => openOverlays().length > 0;

const BACK_ESCAPE = "__fromBack";

/** Escape sent by Back to close the top Ant Design popup (it closes as if Escape was pressed). */
export const isBackEscape = (e: KeyboardEvent) =>
  !!(e as KeyboardEvent & { [BACK_ESCAPE]?: boolean })[BACK_ESCAPE];

function closeTopOverlay() {
  const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true });
  Object.defineProperty(e, BACK_ESCAPE, { value: true });
  window.dispatchEvent(e);
}

function scan() {
  const open = openOverlays();
  if (suspended) {
    if (open.length === 0) suspended = false;
    return;
  }
  for (const [el, layer] of domLayers)
    if (!open.includes(el)) {
      domLayers.delete(el);
      removeLayer(layer);
    }
  for (const el of open)
    if (!domLayers.has(el)) {
      const layer = { onBack: closeTopOverlay };
      domLayers.set(el, layer);
      addLayer(layer);
    }
}

/** Starts watching Back. Safe to call more than once. */
export function startBackStack() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("popstate", onPop);
  // A tap is when a layer that opened without one gets its step.
  window.addEventListener("pointerdown", arm, true);
  window.addEventListener("keydown", arm, true);
  setInterval(scan, 150);
}

/**
 * While `active`, Back calls `onBack` instead of leaving. `onBack` may close the thing, ask first, or
 * do nothing (then the next Back, without a tap in between, goes on to what is under it).
 */
export function useBackLayer(active: boolean, onBack: () => void) {
  const ref = useRef(onBack);
  useEffect(() => {
    ref.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    startBackStack();
    const layer = { onBack: () => ref.current() };
    addLayer(layer);
    return () => removeLayer(layer);
  }, [active]);
}

/** Call before opening a screen with router.push, so leaving it can go back instead of adding a step. */
export const noteInAppNav = () => {
  inAppNav = true;
};

/**
 * Leaves the current screen: takes back every step its layers own, then calls `navigate`, which is
 * given whether the screen was opened from inside the app (then going back returns there).
 */
export function leaveScreen(navigate: (cameFromApp: boolean) => void) {
  const d = depth();
  const fromApp = inAppNav;
  inAppNav = false;
  layers.length = 0;
  domLayers.clear();
  armed = 0;
  suspended = true;
  if (d > 0) {
    ignore++;
    afterIgnore = () => navigate(fromApp);
    window.history.go(-d);
  } else navigate(fromApp);
}
