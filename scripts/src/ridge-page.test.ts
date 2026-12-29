import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRidge } from './ridge';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-ridge-page-test-'));
  await writeFile(join(dir, 'in.html'), '<html><head></head><body></body></html>');
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const PAGE = '<html><head></head><body></body></html>';
const META = '<meta name="credo-body-encoding" content="on">';

/** The verb as ops/app.sh runs it: no connection in the environment, since it needs none. */
async function page(...argv: string[]) {
  const lines: string[] = [];
  const errors: string[] = [];
  const status = await runRidge(
    ['page', ...argv],
    {},
    {
      out: (line) => void lines.push(line),
      show: () => undefined,
      err: (line) => void errors.push(line),
    },
  );
  return { status, lines, errors };
}

describe('ridge page, which writes the UI’s index.html for the environment', () => {
  it('writes the page with the meta when on, and says so', async () => {
    const out = join(dir, 'on.html');
    const ran = await page('on', join(dir, 'in.html'), out);

    expect(ran).toEqual({ status: 0, lines: ['page: body encoding on'], errors: [] });
    expect(await readFile(out, 'utf8')).toBe(PAGE.replace('<head>', `<head>${META}`));
  });

  it('writes the page as it was when off', async () => {
    const out = join(dir, 'off.html');
    const ran = await page('off', join(dir, 'in.html'), out);

    expect(ran.status).toBe(0);
    expect(await readFile(out, 'utf8')).toBe(PAGE);
  });

  it('writes the console’s two links where their addresses are given, and nothing for empty ones', async () => {
    const out = join(dir, 'links.html');
    await page('off', join(dir, 'in.html'), out, '', 'https://docs.example.test/');
    expect(await readFile(out, 'utf8')).toBe(
      PAGE.replace('<head>', '<head><meta name="credo-docs" content="https://docs.example.test/">'),
    );
  });

  it('refuses a word that is not on or off, a missing file name and an extra one, writing nothing', async () => {
    const out = join(dir, 'never.html');
    for (const argv of [
      ['maybe', join(dir, 'in.html'), out],
      ['on', join(dir, 'in.html')],
      ['on'],
      [],
      ['on', join(dir, 'in.html'), out, '', '', 'extra'],
    ]) {
      const ran = await page(...argv);
      expect(ran.status, argv.join(' ')).toBe(2);
      expect(ran.errors[0]).toContain('page <on|off> <index.html in> <index.html out>');
    }
    await expect(readFile(out)).rejects.toThrow('ENOENT');
  });

  it('fails, writing nothing, on a page with no head when on', async () => {
    await writeFile(join(dir, 'headless.html'), '<div></div>');
    const out = join(dir, 'headless-out.html');
    const ran = await page('on', join(dir, 'headless.html'), out);

    expect(ran.status).toBe(1);
    expect(ran.errors[0]).toContain('no <head>');
    await expect(readFile(out)).rejects.toThrow('ENOENT');
  });
});
