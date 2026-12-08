"use client";

import { useEffect } from "react";

/** A pop-up menu (the ⋮ menus) that is open right now, not one that is just fading out. */
function openMenu(): Element | null {
  for (const el of document.querySelectorAll(".ant-dropdown")) {
    if (!el.className.includes("hidden") && !el.className.includes("-leave"))
      return el;
  }
  return null;
}

/**
 * While a pop-up menu is open, the first tap outside it only closes the menu. It does not also press
 * whatever was tapped (open a project, switch tab, follow a link). Tapping the menu itself or the
 * button that opened it works as normal.
 */
export default function MenuOutsideClickGuard() {
  useEffect(() => {
    let armed = 0; // time of the outside press that closed a menu, 0 = none

    const onDown = (e: Event) => {
      armed = 0;
      const menu = openMenu();
      if (!menu) return;
      const target = e.target as Element | null;
      if (!target || menu.contains(target)) return;
      if (target.closest(".ant-dropdown-trigger")) return; // the ⋮ button toggles the menu on its own
      armed = Date.now();
    };

    const onClick = (e: Event) => {
      if (!armed) return;
      const fresh = Date.now() - armed < 1000;
      armed = 0;
      if (!fresh) return;
      e.preventDefault();
      e.stopPropagation();
    };

    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return null;
}
