// Builds the apps' launcher icons, splash images and landing photos from the website's own artwork:
// the "K" mark in src/app/icon.svg and the travel photos in src/assets/images.
// Run from the repository root:  node mobile/tool/make_assets.mjs
// Uses the website's own `sharp` dependency. Safe to run again; it only rewrites generated files.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(join(root, "package.json"));
const sharp = require("sharp");

// The website's mark (src/components/ui/Logo.tsx), drawn on a 40-unit square.
const mark = (light = "#fff") => `
  <path d="M6 4h8v32H6z" fill="#A78BFA"/>
  <path d="M34 4H23.6L16 14.6V20l3.2 1.6z" fill="#38D9F8"/>
  <path d="M16 22.4 25 36h10.2L21.4 16.6 16 21z" fill="${light}"/>`;

const apps = {
  owner_customer: {
    // Same as the website's favicon: navy tile, K mark.
    background: `<rect width="64" height="64" fill="#10152C"/>`,
    extra: "",
  },
  driver: {
    // Driver app: violet tile with a cyan road stripe, so the two icons are easy to tell apart.
    background: `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6D3BE6"/><stop offset="1" stop-color="#30245C"/></linearGradient></defs>
      <rect width="64" height="64" fill="url(#g)"/>`,
    extra: `<rect x="12" y="54" width="40" height="3" rx="1.5" fill="#38D9F8"/>`,
  },
};

const icon = ({ background, extra }, size) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${background}
    <g transform="translate(11.5 10)">${mark()}</g>${extra}</svg>`), { density: 600 })
    .resize(size, size).png().toBuffer();

// Mark alone on a transparent square, `inner` of `canvas` units, for splash screens.
const splash = (size, inner) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${inner} ${inner}">
    <g transform="translate(${(inner - 40) / 2 + 1} ${(inner - 40) / 2})">${mark()}</g></svg>`), { density: 600 })
    .resize(size, size).png().toBuffer();

const write = (file, data) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, data); };
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

for (const [name, style] of Object.entries(apps)) {
  const res = join(root, "mobile", name, "android/app/src/main/res");
  for (const [d, scale] of Object.entries(densities)) {
    write(join(res, `mipmap-${d}/ic_launcher.png`), await icon(style, Math.round(48 * scale)));
    // Pre-Android 12 splash: 96dp mark.  Android 12+: 288dp canvas, mark inside the 192dp safe circle.
    write(join(res, `drawable-${d}/splash_logo.png`), await splash(Math.round(96 * scale), 40));
    write(join(res, `drawable-${d}/splash_icon.png`), await splash(Math.round(288 * scale), 120));
  }
  // iOS app icons, every size the project's Contents.json asks for.
  const set = join(root, "mobile", name, "ios/Runner/Assets.xcassets/AppIcon.appiconset");
  const contents = JSON.parse(readFileSync(join(set, "Contents.json"), "utf8"));
  for (const image of contents.images) {
    const px = Math.round(parseFloat(image.size) * parseInt(image.scale));
    // iOS rejects icons with transparency, and these have none.
    write(join(set, image.filename), await icon(style, px));
  }
  // A 512 px copy for the Play Store listing.
  write(join(root, "mobile", name, "store/icon-512.png"), await icon(style, 512));
}

// Landing photos: the same representative pictures the website's Kalai Travels page shows.
const photos = {
  owner_customer: [
    "travel-backwaters", "travel-driver", "travel-mountain-road", "travel-taxi", "travel-coach", "travel-taj-mahal",
    "eco-plate-table", "eco-plate-leaf", "eco-round-plates", "eco-areca-palm",
  ],
  driver: ["travel-driver", "travel-mountain-road"],
};
for (const [name, list] of Object.entries(photos)) {
  for (const photo of list) {
    const out = await sharp(join(root, "src/assets/images", `${photo}.jpg`))
      .resize({ width: 1080, withoutEnlargement: true }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
    write(join(root, "mobile", name, "assets/images", `${photo}.jpg`), out);
  }
}
// Real photographs from the construction site's gallery (public/mnm/photos), as on its website.
for (const photo of ["aerial", "homes", "police", "road", "civic", "campus", "housing", "brickwork", "redroof", "opening"]) {
  const out = await sharp(join(root, "public/mnm/photos", `${photo}.webp`))
    .resize({ width: 1080, withoutEnlargement: true }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
  write(join(root, "mobile/owner_customer/assets/images", `mnm-${photo}.jpg`), out);
}
console.log("Icons, splash images and photos written.");
