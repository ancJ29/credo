// pnpm --filter @credo/scripts exec node --import tsx ../walk/screens-look.ts <folder> <folder for a red>:
// the screens about to be published, opened once in a browser. The page is served from the folder at an
// address that names no company, so it asks no server anything and draws the screen of an address with
// no company (`UnknownClient`). Green: that screen's title is seen, and the page's console holds no
// error. Red: the title is not seen (nothing drawn, or something else), or an error in the console, a
// script's throw among them. The one console line passed over is the browser's own word that a call to
// `/api/` failed: there is no server here. A red keeps a picture and the console's lines.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { DICTIONARIES } from '@credo/ui/words';
import { chromium, type Page } from '@playwright/test';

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

const [folder, red] = process.argv.slice(2);
if (!folder || !red) throw new Error('usage: screens-look <folder> <folder for a red>');

const isCall = (address: string) =>
  URL.canParse(address) && new URL(address).pathname.startsWith('/api/');

// The machine's own Chrome where the workflow names it, else Playwright's: nothing is downloaded.
const browser = await chromium.launch({ channel: process.env.CREDO_BROWSER_CHANNEL });
const errors: string[] = [];
let page: Page | undefined;
let failed: string | null = null;
try {
  page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const { url } = message.location();
    if (message.text().startsWith('Failed to load resource') && isCall(url))
      return console.log(`no server here, passed over: ${url}`);
    errors.push(`${message.text()} ${url}`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (isCall(url.href)) return route.fulfill({ status: 503, body: '' });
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
  await page
    .getByRole('heading', { name: DICTIONARIES.vi.unknownClient.title, exact: true })
    .waitFor({ timeout: 15_000 });
  await page.waitForLoadState('networkidle');
} catch (error) {
  failed = (error as Error).message;
}
const lines = [...errors.map((error) => `console: ${error}`), ...(failed ? [failed] : [])];
if (lines.length > 0) {
  await mkdir(red, { recursive: true });
  await page?.screenshot({ path: join(red, 'screen.png'), fullPage: true }).catch(() => {});
  await writeFile(join(red, 'console.txt'), `${lines.join('\n')}\n`);
}
await browser.close();
for (const line of lines) console.log(line);
if (lines.length > 0) {
  console.log(`red: the picture and the console's lines are in ${red}`);
  process.exit(1);
}
console.log('the page drew, with no error in its console');
