// Draws every icon for the app and the website. Large ones show Harmony in her frame, rendered from her
// painted layers. Up to 64 pixels, shrinking a painting only blurs it, so those are drawn as simple shapes.
// Run `node art/icons.js`, then `python3 art/icons.py` for the .ico and .icns files.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = path.join(import.meta.dirname, '..');
const renderer = path.join(root, 'src/renderer/src');
const data = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(renderer, 'assets/face', file)).toString('base64')}`;
const art = { bg: data('bg.jpg', 'image/jpeg'), back: data('back.webp', 'image/webp'), face: data('face.webp', 'image/webp'), front: data('front.webp', 'image/webp') };
const faceCode = fs.readFileSync(path.join(renderer, 'face/face.js'), 'utf8').replace('export function createFace', 'window.createFace = function');

// The frame's scalloped inner edge, as in the app (1000 x 1000).
const n = 5, e = 28, r = (1000 - 2 * e) / n / 2;
let hole = `M${e} ${e}`;
for (const [x, y] of [[0, 1], [1, 0], [0, -1], [-1, 0]])
  for (let i = 0; i < n; i++) hole += `a${r} ${r * 0.42} ${x ? 0 : 90} 0 1 ${x * 2 * r} ${y * 2 * r}`;
hole += 'Z';

const defs = `<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#f3dc97"/><stop offset=".2" stop-color="#a97f35"/><stop offset=".42" stop-color="#e3bf6b"/><stop offset=".6" stop-color="#8d6526"/><stop offset=".8" stop-color="#dcb45c"/><stop offset="1" stop-color="#7c5520"/></linearGradient></defs>`;
const portrait = '<image href="PORTRAIT" width="1000" height="1000"/>';

/** The framed portrait. `radius` rounds the frame; the picture is drawn a little smaller so the brass stays whole. */
const framed = (radius) => `<g><clipPath id="c${radius}"><rect width="1000" height="1000" rx="${radius}"/></clipPath>
  <g clip-path="url(#c${radius})"><rect width="1000" height="1000" fill="url(#g)"/>
  <g transform="translate(40 40) scale(.92)">${portrait}
  <path d="M-60 -60H1060V1060H-60Z${hole}" fill="url(#g)" stroke="#fbe9b4" stroke-width="4"/></g></g>
  <rect x="4" y="4" width="992" height="992" rx="${Math.max(radius - 4, 0)}" fill="none" stroke="#6d4b1a" stroke-width="8"/></g>`;

/** For small sizes: her face and roses in a gold ring, in flat shapes. Under 24 pixels only the main ones are left. */
const face = (size, dot = '') => {
  const tiny = size < 24;
  const px = 1000 / size; // one pixel
  const ring = Math.max(1, Math.round(size * 0.06)) * px;
  const roses = tiny
    ? [[215, 330, 105, 'r'], [350, 200, 115, 'c'], [500, 150, 125, 'p'], [650, 200, 115, 'r'], [785, 330, 105, 'c']]
    : [[178, 420, 62, 'c'], [822, 420, 62, 'r'], [225, 318, 78, 'r'], [775, 318, 78, 'c'], [310, 226, 88, 'p'], [690, 226, 88, 'o'], [405, 170, 78, 'c'], [595, 170, 78, 'r'], [500, 150, 104, 'p']];
  const tones = { r: ['#c9304f', '#7d1230'], c: ['#fff0cf', '#d9a55f'], p: ['#f58fa8', '#b83a62'], o: ['#f7b48c', '#c25f3c'] };
  const rose = ([x, y, s, t]) => `<circle cx="${x}" cy="${y}" r="${s}" fill="${tones[t][0]}"/>` +
    (tiny ? '' : `<circle cx="${x}" cy="${y}" r="${s * 0.52}" fill="none" stroke="${tones[t][1]}" stroke-width="${s * 0.2}" opacity=".6"/><circle cx="${x}" cy="${y}" r="${s * 0.18}" fill="${tones[t][1]}"/>`);
  const eye = (x, d) => tiny
    ? `<ellipse cx="${x}" cy="520" rx="52" ry="50" fill="#3a1512"/>`
    : size < 40 ? `<ellipse cx="${x}" cy="522" rx="48" ry="46" fill="#3a1512"/><path d="M${x - 50 * d} 428H${x + 66 * d}" stroke="#7a4030" stroke-width="26"/>`
    : `<path d="M${x - 54 * d} 534Q${x - 8 * d} 474 ${x + 62 * d} 518Q${x + 8 * d} 572 ${x - 54 * d} 534Z" fill="#fff6ea"/><circle cx="${x}" cy="521" r="31" fill="#6b3517"/>${size >= 48 ? `<circle cx="${x - 9}" cy="510" r="10" fill="#fff"/>` : ''}<path d="M${x - 54 * d} 532Q${x - 8 * d} 470 ${x + 70 * d} 510" fill="none" stroke="#2f1312" stroke-width="17" stroke-linecap="round"/><path d="M${x - 46 * d} 446Q${x + 14 * d} 416 ${x + 72 * d} 446" fill="none" stroke="#6a3324" stroke-width="15" stroke-linecap="round"/>`;
  return `<clipPath id="f"><circle cx="500" cy="500" r="${500 - ring / 2}"/></clipPath>
  <g clip-path="url(#f)"><rect width="1000" height="1000" fill="#5c2a66"/>
  <path d="M500 130C740 130 850 330 850 560V1000H150V560C150 330 260 130 500 130Z" fill="#54271c"/>
  ${tiny ? '' : '<path d="M235 420C200 620 235 800 215 1000M765 420C800 620 765 800 785 1000" fill="none" stroke="#8a4a2e" stroke-width="30"/>'}
  <path d="M410 760H590V1000H410Z" fill="#b87353"/>
  <path d="M500 250C660 250 725 380 720 540C714 700 610 880 500 880C390 880 286 700 280 540C275 380 340 250 500 250Z" fill="#eab088"/>
  ${tiny ? '' : '<path d="M500 250C660 250 725 380 720 540C714 700 610 880 500 880C590 800 640 690 645 540C648 400 610 290 500 250Z" fill="#cf8a66" opacity=".55"/><circle cx="352" cy="640" r="52" fill="#e0705f" opacity=".5"/><circle cx="648" cy="640" r="52" fill="#d05a50" opacity=".5"/><path d="M482 650Q500 668 522 650" fill="none" stroke="#a5573f" stroke-width="18" stroke-linecap="round"/>'}
  ${eye(tiny ? 400 : 392, -1)}${eye(tiny ? 600 : 608, 1)}
  ${tiny ? '<rect x="425" y="690" width="150" height="62" rx="31" fill="#c2304a"/>' : '<path d="M412 722Q465 712 500 726Q535 712 588 722Q548 794 500 794Q452 794 412 722Z" fill="#cf4a5a"/><path d="M406 718Q500 776 594 718" fill="none" stroke="#8a2436" stroke-width="12" stroke-linecap="round"/>'}
  ${roses.map(rose).join('')}</g>
  <circle cx="500" cy="500" r="${500 - ring / 2}" fill="none" stroke="#e8c260" stroke-width="${ring}"/>${dot}`;
};
const listening = '<circle cx="770" cy="770" r="200" fill="#e0213c" stroke="#fff" stroke-width="60"/>';

const svg = (body, box = '0 0 1000 1000') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="100%" height="100%">${defs}${body}</svg>`;
const app = svg(framed(224));
// macOS leaves a margin around app icons: 824 of 1024.
const mac = svg(framed(224), '-121.4 -121.4 1242.8 1242.8');
const small = (size) => svg(face(size));
const pick = (size) => (size <= 64 ? small(size) : app);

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
  'build/resources/tray.png': [small(16), 16],
  'build/resources/tray@2x.png': [small(32), 32],
  'build/resources/tray-listening.png': [svg(face(16, listening)), 16],
  'build/resources/tray-listening@2x.png': [svg(face(32, listening)), 32],
  'build/resources/badge.png': [svg('<circle cx="500" cy="500" r="430" fill="#e3bf6b" stroke="#4a2356" stroke-width="100"/>'), 32],
  'build/resources/window.png': [app, 512],
  'site/public/apple-touch-icon.png': [svg(framed(0)), 180],
  'site/public/favicon-32.png': [small(32), 32],
  'site/public/favicon-48.png': [small(48), 48],
  'site/public/favicon-96.png': [small(96), 96],
  'site/public/icon-192.png': [app, 192],
  'site/public/icon-512.png': [app, 512],
  'site/public/og.jpg': [og, 1200, 630], // JPEG, since some apps skip large previews.
};
for (const size of [16, 32, 48, 64, 128, 256, 512, 1024]) files[`build/icons/${size}x${size}.png`] = [pick(size), size];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();

// A still of her, warm and looking at you, at 2000 x 2000.
const still = await page.evaluate(async ([code, layers]) => {
  new Function(code)();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:2000px;height:2000px;display:block';
  document.body.append(canvas);
  const harmony = window.createFace(canvas, layers);
  await harmony.ready;
  harmony.pose({ smile: 0.5, brow: 0.1, squint: 0.15, head: { yaw: 0, pitch: 0, roll: 0 } });
  return canvas.toDataURL('image/png'); // Read at once: WebGL clears its picture after the frame.
}, [faceCode, art]);

const scratch = await browser.newPage();
for (const [file, [body, width, height = width]] of Object.entries(files)) {
  // Draw at 1024 or more, then average down to size and sharpen lightly.
  const k = Math.max(1, Math.ceil(1024 / width));
  await page.setViewportSize({ width: width * k, height: height * k });
  await page.setContent(`<style>*{margin:0}body{background:transparent;overflow:hidden}svg{display:block}</style>${body.replaceAll('PORTRAIT', still)}`);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map((image) => image.decode())));
  const big = await page.screenshot(file.endsWith('.jpg') ? { type: 'jpeg', quality: 92 } : { omitBackground: true });
  const sharpen = width > 64 && !file.includes('favicon') ? 0.35 : 0;
  const out = k === 1 ? big : Buffer.from(await scratch.evaluate(async ([b64, w, h, k, sharpen]) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const x = new OffscreenCanvas(img.width, img.height).getContext('2d');
    x.drawImage(img, 0, 0);
    const src = x.getImageData(0, 0, img.width, img.height).data, px = new Float32Array(w * h * 4);
    for (let j = 0; j < h * k; j++) for (let i = 0; i < w * k; i++) {
      const s = (j * w * k + i) * 4, d = (((j / k) | 0) * w + ((i / k) | 0)) * 4, a = src[s + 3];
      for (let c = 0; c < 3; c++) px[d + c] += src[s + c] * a;
      px[d + 3] += a;
    }
    const done = new ImageData(w, h);
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      for (let c = 0; c < 3; c++) px[i + c] = a ? px[i + c] / a : 0;
      px[i + 3] = a / (k * k);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const d = (j * w + i) * 4;
      const around = [d - 4, d + 4, d - w * 4, d + w * 4];
      const inside = i > 0 && j > 0 && i < w - 1 && j < h - 1 && around.every((q) => px[q + 3] === 255);
      for (let c = 0; c < 3; c++) {
        const soft = inside ? around.reduce((sum, q) => sum + px[q + c], 0) / 4 : px[d + c];
        done.data[d + c] = px[d + c] + (px[d + c] - soft) * sharpen;
      }
      done.data[d + 3] = px[d + 3];
    }
    const y = new OffscreenCanvas(w, h);
    y.getContext('2d').putImageData(done, 0, 0);
    const bytes = new Uint8Array(await (await y.convertToBlob()).arrayBuffer());
    let s = '';
    for (const v of bytes) s += String.fromCharCode(v);
    return btoa(s);
  }, [big.toString('base64'), width, height, k, sharpen]), 'base64');
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), out);
}
fs.writeFileSync(path.join(root, 'site/public/favicon.svg'), small(64)); // Sharp at any size, for browsers that take it.
await browser.close();
console.log(`Wrote ${Object.keys(files).length} icon files.`);
