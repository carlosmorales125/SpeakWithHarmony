// Paints Harmony's layers from art.html into the app. Run `node art/build.js`, then `node art/icons.js`.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const out = path.join(import.meta.dirname, '../src/renderer/src/assets/face');
const layers = [
  ['bg', 'jpg', 'image/jpeg', 0.88],
  ['back', 'webp', 'image/webp', 0.88],
  ['face', 'webp', 'image/webp', 0.92],
  ['front', 'webp', 'image/webp', 0.9],
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.log('ERR', error.message));
  await page.goto('file://' + path.join(import.meta.dirname, 'art.html'));
  for (const [name, ext, type, quality] of layers) {
    const url = await page.evaluate((args) => window.out(...args), [name, type, quality]);
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(out, `${name}.${ext}`), bytes);
    console.log(name, Math.round(bytes.length / 1024), 'KB');
  }
  await browser.close();
})();
