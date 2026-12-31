// The quick check's browser (walk/screens-quick.sh): signs in to the seeded company by password, reads
// the list of orders, saves one and finds it there, on a fresh browser too, at a phone's width, with no
// error in the page's console. Nothing is intercepted, so the browser asks the server's permission
// itself: the two names are told to Chrome, which reaches the check's front, whose certificate is made
// for this run. A red keeps a picture and the console's lines.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DICTIONARIES } from '@credo/ui/words';
import { chromium, expect, type Page } from '@playwright/test';
import { addOrderLine, choose, customerChoice, exactly, productChoice } from './support';

const given = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: this is run by walk/screens-quick.sh`);
  return value;
};
const front = `127.0.0.1:${given('QUICK_PORT')}`;
const site = given('QUICK_SITE');
const rules = [site, given('QUICK_SERVER')].map((host) => `MAP ${host} ${front}`).join(', ');
const out = given('QUICK_OUT');
const words = DICTIONARIES.vi;
const slow = { timeout: 30_000 };

const errors: string[] = [];
const browser = await chromium.launch({
  channel: process.env.CREDO_BROWSER_CHANNEL,
  args: [`--host-resolver-rules=${rules}`, '--ignore-certificate-errors'],
});
/** The page at hand, which a red is pictured from. */
let page: Page | undefined;
let failed: string | null = null;
try {
  await quick();
} catch (error) {
  failed = (error as Error).message;
}
if (page && (failed !== null || errors.length > 0)) {
  await page.screenshot({ path: join(out, 'screen.png'), fullPage: true }).catch(() => {});
}
await browser.close();
const lines = [...errors.map((error) => `console: ${error}`), ...(failed ? [failed] : [])];
for (const line of lines) console.log(line);
if (lines.length > 0) {
  await writeFile(join(out, 'console.txt'), `${lines.join('\n')}\n`);
  console.log(`red: the picture and the console's lines are in ${out}`);
  process.exit(1);
}
console.log(
  'signed in, one order saved and found again, on a fresh device too, with no console error',
);

/** A browser that has kept nothing, signed in by password. */
async function signedIn() {
  const opened = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page = opened;
  opened.setDefaultTimeout(30_000);
  opened.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url}`);
  });
  opened.on('pageerror', (error) => errors.push(error.message));
  await opened.addInitScript(() => localStorage.setItem('credo.language', 'vi'));
  await opened.goto(`https://${site}/login?client-code=${given('QUICK_CODE')}`);
  await opened.getByLabel(exactly(words.auth.username)).fill(given('QUICK_NAME'));
  await opened.getByLabel(exactly(words.auth.password)).fill(given('QUICK_PASSWORD'));
  await opened.getByRole('button', { name: words.auth.submit, exact: true }).click();
  await expect(opened.getByLabel(exactly(words.auth.password))).toHaveCount(0, slow);
  return opened;
}

async function quick() {
  const first = await signedIn();
  const button = (name: string) => first.getByRole('button', { name, exact: true });
  await first.goto(`https://${site}/orders`);
  await first.getByRole('link', { name: words.orders.new }).first().click();

  // the office's walk's own steps of a new order on a phone: two steps, then the preview, whose press saves
  await choose(first, words.orders.customer, customerChoice('KH-001'));
  await button(words.orders.stepNext).click();
  await addOrderLine(first, words, productChoice('VT-001'), '2');
  // the press goes on to say what the order holds
  await first.getByRole('button', { name: new RegExp(`^${words.orders.toPreview}`) }).click();
  await button(words.orders.saveDraft).click();
  await first.waitForURL((url) => /^\/orders\/(?!new)[^/]+$/.test(url.pathname), slow);
  const saved = new URL(first.url()).pathname;

  // Back to the list as a person goes, by the order page's own dock: an address typed in would load
  // the app anew at once, ahead of what it keeps on the device.
  await first.getByTestId('record-dock').getByRole('link', { name: words.nav.orders }).click();
  await expect(first.locator(`a[href="${saved}"]`).first()).toBeVisible(slow);
  await first.waitForLoadState('networkidle');

  // The server holds it: a device that kept nothing reads it from there.
  const fresh = await signedIn();
  await fresh.goto(`https://${site}/orders`);
  await expect(fresh.locator(`a[href="${saved}"]`).first()).toBeVisible(slow);
  await fresh.waitForLoadState('networkidle');
}
