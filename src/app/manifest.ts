import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/constants/app";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${APP_NAME} – ${APP_TAGLINE}`,
    short_name: APP_NAME,
    description: "Cut, arrange and merge audio on your phone. Everything stays on your device.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0c0b16",
    theme_color: "#0c0b16",
    categories: ["music", "utilities", "productivity"],
    // "Share" in the phone's gallery or files app lists KiNiStudio and sends the picked files here (see public/sw.js).
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [
          {
            name: "media",
            accept:
              process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true"
                ? ["audio/*", "video/*"]
                : ["audio/*"],
          },
        ],
      },
    },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
