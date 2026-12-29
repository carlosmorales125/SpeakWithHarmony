// Draws every icon for the app and the website from art/portrait.png, a still of Harmony in her frame.
// Run `node art/icons.js`, then `python3 art/icons.py` for the .ico and .icns files.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'portrait.png')).toString('base64');

// The frame's scalloped inner edge, as in the prototype (1000 x 1000).
const n = 5, e = 28, r = (1000 - 2 * e) / n / 2;
let hole = `M${e} ${e}`;
for (const [x, y] of [[0, 1], [1, 0], [0, -1], [-1, 0]])
  for (let i = 0; i < n; i++) hole += `a${r} ${r * 0.42} ${x ? 0 : 90} 0 1 ${x * 2 * r} ${y * 2 * r}`;
hole += 'Z';

const defs = `<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#f3dc97"/><stop offset=".2" stop-color="#a97f35"/><stop offset=".42" stop-color="#e3bf6b"/><stop offset=".6" stop-color="#8d6526"/><stop offset=".8" stop-color="#dcb45c"/><stop offset="1" stop-color="#7c5520"/></linearGradient></defs>`;
// Where the screenshot sits in the frame's 1000 x 1000 units.
const portrait = `<image href="${src}" x="5.8" y="-.5" width="992.8" height="1001.8" preserveAspectRatio="none"/>`;

/** The framed portrait. `radius` rounds the frame; the picture is drawn a little smaller so the brass stays whole. */
const framed = (radius) => `<g><clipPath id="c${radius}"><rect width="1000" height="1000" rx="${radius}"/></clipPath>
  <g clip-path="url(#c${radius})"><rect width="1000" height="1000" fill="url(#g)"/>
  <g transform="translate(40 40) scale(.92)">${portrait}
  <path d="M-60 -60H1060V1060H-60Z${hole}" fill="url(#g)" stroke="#fbe9b4" stroke-width="4"/></g></g>
  <rect x="4" y="4" width="992" height="992" rx="${Math.max(radius - 4, 0)}" fill="none" stroke="#6d4b1a" stroke-width="8"/></g>`;

/** For small sizes: her face and roses in a gold ring. */
const face = (dot = '') => `<clipPath id="f"><circle cx="500" cy="500" r="470"/></clipPath>
  <g clip-path="url(#f)"><g transform="translate(500 500) scale(1.36) translate(-498 -455)">${portrait}</g></g>
  <circle cx="500" cy="500" r="466" fill="none" stroke="#6d4b1a" stroke-width="66"/>
  <circle cx="500" cy="500" r="466" fill="none" stroke="#e3bf6b" stroke-width="46"/>${dot}`;
const listening = '<circle cx="770" cy="770" r="190" fill="#b0182c" stroke="#fff" stroke-width="56"/>';

const svg = (body, box = '0 0 1000 1000') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="100%" height="100%">${defs}${body}</svg>`;
const app = svg(framed(224));
// macOS leaves a margin around app icons: 824 of 1024.
const mac = svg(framed(224), '-121.4 -121.4 1242.8 1242.8');
const small = svg(face());
const pick = (size) => (size < 64 ? small : app);

const spread = (i, step) => (i * step) % 1;
const stars = Array.from({ length: 70 }, (_, i) => {
  const x = spread(i + 1, 0.7548777) * 1200, y = spread(i + 1, 0.5698403) * 630, s = 1.5 + (i % 4);
  return `<path transform="translate(${x} ${y}) scale(${s})" d="M0-3L.7-.7 3 0 .7.7 0 3-.7.7-3 0-.7-.7Z" fill="#f0dda0" opacity="${0.35 + (i % 5) / 9}"/>`;
}).join('');
const og = svg(`<defs><radialGradient id="b"><stop stop-color="#6d3f78"/><stop offset="1" stop-color="#25122f"/></radialGradient></defs>
  <rect width="1200" height="630" fill="url(#b)"/>${stars}<svg x="325" y="40" width="550" height="550" viewBox="0 0 1000 1000">${framed(110)}</svg>`, '0 0 1200 630');

const files = {
  'build/icon.png': [app, 1024],
  'build/icon-mac.png': [mac, 1024],
  'build/resources/tray.png': [small, 16],
  'build/resources/tray@2x.png': [small, 32],
  'build/resources/tray-listening.png': [svg(face(listening)), 16],
  'build/resources/tray-listening@2x.png': [svg(face(listening)), 32],
  'build/resources/badge.png': [svg('<circle cx="500" cy="500" r="430" fill="#e3bf6b" stroke="#4a2356" stroke-width="100"/>'), 32],
  'build/resources/window.png': [app, 512],
  'site/public/apple-touch-icon.png': [svg(framed(0)), 180],
  'site/public/favicon-32.png': [small, 32],
  'site/public/favicon-48.png': [small, 48],
  'site/public/favicon-96.png': [small, 96],
  'site/public/icon-192.png': [app, 192],
  'site/public/icon-512.png': [app, 512],
  'site/public/og.jpg': [og, 1200, 630], // JPEG, since some apps skip large previews.
};
for (const size of [16, 32, 48, 64, 128, 256, 512, 1024]) files[`build/icons/${size}x${size}.png`] = [pick(size), size];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, [body, width, height = width]] of Object.entries(files)) {
    // Draw at 1024 or more, then halve down to size, so small icons stay smooth.
    const k = Math.max(1, Math.ceil(1024 / width));
    await page.setViewportSize({ width: width * k, height: height * k });
    await page.setContent(`<style>*{margin:0}body{background:transparent;overflow:hidden}svg{display:block}</style>${body}`);
    const big = await page.screenshot(file.endsWith('.jpg') ? { type: 'jpeg', quality: 86 } : { omitBackground: true });
    const out = k === 1 ? big : Buffer.from((await page.evaluate(async ([b64, w, h]) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      let c = img, cw = img.width, ch = img.height;
      const step = (nw, nh) => { const d = new OffscreenCanvas(nw, nh), x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, nw, nh); c = d; cw = nw; ch = nh; };
      while (cw / 2 > w) step(Math.round(cw / 2), Math.round(ch / 2));
      step(w, h);
      const bytes = new Uint8Array(await (await c.convertToBlob()).arrayBuffer());
      let s = ''; for (const v of bytes) s += String.fromCharCode(v);
      return btoa(s);
    }, [big.toString('base64'), width, height])), 'base64');
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), out);
  }
  await browser.close();
  console.log(`Wrote ${Object.keys(files).length} icon files.`);
})();
