import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TAUGHT_LANGUAGES } from '../../src/shared/languages';

const PAGES = ['/', '/download/', '/support/', '/terms/', '/privacy/'];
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
