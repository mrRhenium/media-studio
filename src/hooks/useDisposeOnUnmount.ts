import { useEffect } from "react";

/**
 * Shuts a player down when its screen really goes away. In development React mounts every screen twice on
 * purpose (mount, unmount, mount); shutting down on that first unmount would break a player that is still in
 * use (it dropped the videos on top in the player popup). So the shutdown waits a moment and is called off
 * when the screen comes straight back.
 */
export function useDisposeOnUnmount(player: { dispose: () => void }) {
  useEffect(() => {
    const pending = pendingDispose.get(player);
    if (pending) {
      clearTimeout(pending);
      pendingDispose.delete(player);
    }
    return () => {
      pendingDispose.set(
        player,
        setTimeout(() => {
          pendingDispose.delete(player);
          player.dispose();
        }, 0),
      );
    };
  }, [player]);
}

const pendingDispose = new WeakMap<object, ReturnType<typeof setTimeout>>();
