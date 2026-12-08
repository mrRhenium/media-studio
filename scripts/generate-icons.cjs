/**
 * Builds every app icon from public/assets/new_logo.png (the one source image).
 * Run from the project folder after replacing that file:  node scripts/generate-icons.cjs
 * (uses `sharp`, which is installed together with Next.js)
 *
 * Writes: public/icons/icon-192.png, icon-512.png, maskable-512.png, src/app/icon.png, src/app/apple-icon.png
 */
const sharp = require("sharp");
const fs = require("fs");

const SOURCE = "public/assets/new_logo.png";
const CORNER = 0.19; // the logo's own corner radius, as a share of its width
const PAD = "#1d1e24"; // dark fill for the full-bleed icons (matches the logo's background)

async function cropToArtwork() {
  const { data, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3;
      if (data[i] + data[i + 1] + data[i + 2] > 45) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  const inset = 3; // step inside the edge so no black fringe is left
  const side = Math.min(x1 - x0, y1 - y0) + 1 - inset * 2;
  const left = Math.round((x0 + x1) / 2 - side / 2), top = Math.round((y0 + y1) / 2 - side / 2);
  return sharp(SOURCE).removeAlpha().extract({ left, top, width: side, height: side }).png().toBuffer();
}

const rounded = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * CORNER}" fill="#fff"/></svg>`);

/** The artwork at `size`, with transparent rounded corners. */
async function roundedIcon(art, size) {
  return sharp(art).resize(size, size).composite([{ input: rounded(size), blend: "dest-in" }]).png().toBuffer();
}

(async () => {
  const art = await cropToArtwork();
  const w = (f, b) => fs.writeFileSync(f, b);
  w("public/icons/icon-192.png", await roundedIcon(art, 192));
  w("public/icons/icon-512.png", await roundedIcon(art, 512));
  w("src/app/icon.png", await roundedIcon(art, 192));
  // Full-bleed (no transparency): the phone rounds these itself.
  const bg = (size) => ({ create: { width: size, height: size, channels: 3, background: PAD } });
  w("src/app/apple-icon.png", await sharp(bg(180)).composite([{ input: await roundedIcon(art, 180) }]).png().toBuffer());
  // Android maskable: artwork kept inside the central 80% so any mask shape stays clear of the edges.
  w("public/icons/maskable-512.png", await sharp(bg(512)).composite([{ input: await roundedIcon(art, 400), left: 56, top: 56 }]).png().toBuffer());
  // Bump the service-worker version so phones that already installed the app drop their old saved copies.
  const sw = fs.readFileSync("public/sw.js", "utf8");
  fs.writeFileSync("public/sw.js", sw.replace(/const VERSION = "v(\d+)";/, (_, n) => `const VERSION = "v${+n + 1}";`));
  console.log("icons written, service worker version bumped");
})();
