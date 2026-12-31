import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TAUGHT_LANGUAGES } from '../../src/shared/languages';

const POSTS = readdirSync('site/src/content/blog/en').map(
  (file) => `/blog/${file.replace(/\.md$/, '')}/`,
);
const PAGES = [
  ...['/', '/download/', '/support/', '/terms/', '/privacy/', '/changelog/', '/blog/'],
  ...POSTS,
];
const at = (code: string, path: string) => (code === 'en' ? path : `/${code}${path}`);

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}

test('has every page in every language, and no broken links', () => {
  const files = readdirSync('site/dist', { recursive: true, encoding: 'utf8' });
  const pages = files.filter((file) => file.endsWith('.html'));
  expect(pages).toHaveLength(TAUGHT_LANGUAGES.length * PAGES.length + 1);
  const broken = new Set<string>();
  for (const file of pages) {
    const html = readFileSync(join('site/dist', file), 'utf8');
    // A text that was never filled in.
    expect(html, file).not.toContain('{{');
    for (const [, link = ''] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const target = join('site/dist', link);
      if (!existsSync(link.endsWith('/') ? join(target, 'index.html') : target)) broken.add(link);
    }
  }
  expect([...broken]).toEqual([]);
});

for (const code of ['en', 'ar', 'de']) {
  test(`works for everyone, in ${code}`, async ({ page }) => {
    const problems = watch(page);
    for (const path of PAGES) {
      await page.goto(at(code, path));
      await expect(page.locator('html')).toHaveAttribute('dir', code === 'ar' ? 'rtl' : 'ltr');
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${path} ${id} ${nodes[0]?.html}`)).toEqual([]);
      // Nothing runs off a phone's screen.
      await page.setViewportSize({ width: 360, height: 740 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide, path).toBeLessThanOrEqual(360);
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    expect(problems).toEqual([]);
  });
}

// One test per language: together they can take longer than one test may on a slow machine.
for (const code of TAUGHT_LANGUAGES) {
  test(`keeps the header tidy on a phone: ${code}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(at(code, '/'));
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const brand = await box('.brand');
    const picker = await box('.picker summary');
    const menu = await box('.site-header nav');
    // Her name and the language share a line, and the menu is below both.
    expect(Math.abs(brand.y + brand.height / 2 - picker.y - picker.height / 2)).toBeLessThan(4);
    expect(menu.y).toBeGreaterThanOrEqual(
      Math.max(brand.y + brand.height, picker.y + picker.height),
    );
    // No link breaks into two lines.
    for (const link of await page.locator('.site-header nav a').all()) {
      expect((await link.boundingBox())!.height).toBeLessThan(50);
    }
    await expect(page.locator('footer').getByRole('link', { name: 'Quanhex' })).toHaveAttribute(
      'href',
      'https://quanhex.com',
    );
  });
}

test('fits the language list on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.locator('.picker summary').click();
  await expect(page.getByRole('link', { name: 'Français' })).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(360);
});

test('shows posts and changes, and says when they are in English', async ({ page }) => {
  await page.goto('/es/');
  await page.getByRole('link', { name: 'Blog' }).click();
  await page.getByRole('link', { name: /Meet Harmony/ }).click();
  await expect(page.getByText('Este texto aún no está disponible en español')).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://speakwithharmony.com/blog/meet-harmony/',
  );
  // Links in a post stay in the reader's language.
  await page.getByRole('link', { name: 'Download Harmony' }).click();
  await expect(page).toHaveURL('/es/download/');
  await page.getByRole('link', { name: 'Cambios' }).click();
  await expect(page.getByRole('heading', { name: /1\.0\.0/ })).toBeVisible();
  // HTML in the notes is shown as text.
  await expect(page.getByText('<script>alert(1)</script>')).toBeVisible();
  const feed = await page.request.get('/blog/rss.xml');
  expect(await feed.text()).toContain('https://speakwithharmony.com/blog/meet-harmony/');
});

test('remembers the language someone picked', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Language:').click();
  await page.getByRole('link', { name: 'Français' }).click();
  await expect(page).toHaveURL('/fr/');
  await page.goto('/');
  await expect(page).toHaveURL('/fr/');
});

test('offers the newest version, and points at this computer’s', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64)' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgentData', { value: { platform: 'Windows' } });
  });
  await page.goto('http://127.0.0.1:4329/download/');
  await expect(page.getByText('Version 1.0.0, December 30, 2026')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ has: page.getByText('For your computer').and(page.locator(':visible')) })).toHaveText(
    /Windows/,
  );
  await context.close();
});

test('shares an email only with a tick and the check for people', async ({ page }) => {
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'window.turnstile = { render: () => "1", getResponse: () => "token", reset() {} };',
    }),
  );
  await page.goto('/support/');
  const button = page.getByRole('button', { name: 'Share my email' });
  await page.getByLabel('Your email').fill('ana@example.com');
  await button.click();
  await expect(page.getByRole('status')).toHaveText(/Tick the box first/);
  await page.getByRole('checkbox').check();
  await button.click();
  await expect(page.getByRole('status')).toHaveText(/Your email was shared/);
});
