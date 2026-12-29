// The quick check's browser (walk/screens-quick.sh): signs in to the seeded company by password, reads
// the list of orders, saves one, at a phone's width, with no error in the page's console. Nothing is
// intercepted, so the browser asks the server's permission itself: the two names are told to Chrome,
// which reaches the check's front, whose certificate is made for this run. A red keeps a picture and
// the console's lines.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DICTIONARIES } from '@credo/ui/words';
import { chromium, expect, type Locator, type Page } from '@playwright/test';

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

/** A field's whole label, the star of a required one allowed. */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

const errors: string[] = [];
const browser = await chromium.launch({
  channel: process.env.CREDO_BROWSER_CHANNEL,
  args: [`--host-resolver-rules=${rules}`, '--ignore-certificate-errors'],
});
let page: Page | undefined;
let failed: string | null = null;
try {
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(30_000);
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url}`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('credo.language', 'vi'));
  await quick(page);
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
console.log('signed in, the orders read, one saved, with no error in the console');

async function quick(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  /** A choice of a phone's sheet, found by the code it shows. */
  const choose = async (label: string, code: string, within: Page | Locator = page) => {
    await within.getByRole('button', { name: exactly(label) }).click();
    const choice = page.getByRole('radio', { name: new RegExp(code) });
    await choice.click();
    await expect(choice).toHaveCount(0);
  };

  await page.goto(`https://${site}/login?client-code=${given('QUICK_CODE')}`);
  await page.getByLabel(exactly(words.auth.username)).fill(given('QUICK_NAME'));
  await page.getByLabel(exactly(words.auth.password)).fill(given('QUICK_PASSWORD'));
  await button(words.auth.submit).click();
  await expect(page.getByLabel(exactly(words.auth.password))).toHaveCount(0, slow);

  await page.goto(`https://${site}/orders`);
  await page.getByRole('link', { name: words.orders.new }).first().click();

  await choose(words.orders.customer, 'KH-001');
  await button(words.orders.stepNext).click();
  await button(words.orders.stepNext).click();
  await choose(
    words.orders.product,
    'VT-001',
    page.getByRole('region', { name: words.lists.products.newButton, exact: true }),
  );
  await page.getByLabel(words.orders.quantity, { exact: true }).fill('2');
  await button(words.orders.stepNext).click();
  await button(words.orders.saveDraft).click();
  await page.waitForURL((url) => /^\/orders\/(?!new)[^/]+$/.test(url.pathname), slow);
  const saved = new URL(page.url()).pathname;

  await page.goto(`https://${site}/orders`);
  await expect(page.locator(`a[href="${saved}"]`).first()).toBeVisible(slow);
  await page.waitForLoadState('networkidle');
}
