// node screens-look.ts <folder>: the screens about to be published, opened once in a browser. The page
// is served from the folder at an address that names no company, so it draws without a server. Red:
// nothing drawn, or an error in the page's console.
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from '@playwright/test';

const ORIGIN = 'https://look.invalid';
const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('usage: node screens-look.ts <folder>');

// The runner's own Chrome: nothing is downloaded.
const browser = await chromium.launch({ channel: 'chrome' });
const errors: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    // A path with no extension is the page's own route, as `_redirects` serves it.
    const file = extname(url.pathname) ? url.pathname : '/index.html';
    try {
      const body = await readFile(join(folder, file));
      await route.fulfill({
        body,
        contentType: TYPES[extname(file)] ?? 'application/octet-stream',
      });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
  await page.goto(`${ORIGIN}/`);
  await page.locator('#root > *').first().waitFor({ timeout: 30_000 });
  await page.waitForLoadState('networkidle');
} finally {
  await browser.close();
  for (const error of errors) console.log(`console: ${error}`);
}
if (errors.length > 0) process.exit(1);
console.log('the page drew, with no error in its console');
