import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { channelOf, redirectsFile, screensCommand } from './screens';

const LIST =
  '# a comment\n\nreview shop-site https://app.example.test ridge quick\nbare - - - look\n';
const SCRIPT = '/assets/index-Ab_1-2.js';
const BUILT = `<html><head><script type="module" crossorigin src="${SCRIPT}"></script></head><body></body></html>`;

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-screens-test-'));
  await mkdir(join(dir, 'built'));
  await writeFile(join(dir, 'built', 'index.html'), BUILT);
  await writeFile(join(dir, 'built', 'app.js'), 'x');
  await writeFile(join(dir, 'channels'), LIST);
});
afterAll(() => rm(dir, { recursive: true, force: true }));

async function run(...args: string[]) {
  const lines: string[] = [];
  let outputs = '';
  const status = await screensCommand(args, {
    out: (line) => void lines.push(line),
    outputs: (text) => Promise.resolve(void (outputs += text)),
  });
  return { status, lines, outputs };
}

const prepare = (name: string, ...links: string[]) =>
  run(name, join(dir, 'channels'), join(dir, 'built'), join(dir, name), ...links);
const made = (name: string, file: string) => readFile(join(dir, name, file), 'utf8');

describe('a channel’s line', () => {
  it('is read by its name, `-` for a site or a server not known', () => {
    expect(channelOf(LIST, 'review')).toEqual({
      name: 'review',
      site: 'shop-site',
      server: 'https://app.example.test',
      env: 'ridge',
      check: 'quick',
    });
    expect(channelOf(LIST, 'bare')).toEqual({
      name: 'bare',
      site: null,
      server: null,
      env: null,
      check: 'look',
    });
  });

  it('is refused where the channel is not listed or the line is of another shape', () => {
    expect(() => channelOf(LIST, 'live')).toThrowError('no channel live');
    for (const [line, said] of [
      ['c Bad_Site - - look', 'site'],
      ['c --prod - - look', 'site'],
      ['c site http://app.example.test - look', 'server'],
      ['c site https://app.example.test/x - look', 'server'],
      ['c site - Bad_Env look', 'env'],
      ['c site - - other', 'the line is not'],
      ['c site - - look more', 'the line is not'],
      ['c site - look', 'the line is not'],
      ['c site -', 'the line is not'],
      ['c', 'site'],
    ]) {
      expect(() => channelOf(line, 'c'), line).toThrowError(said);
    }
  });

  it('the repository’s own list reads, and holds the channel the workflow publishes', async () => {
    const list = await readFile(
      fileURLToPath(new URL('../../ops/screens-channels', import.meta.url)),
      'utf8',
    );
    expect(channelOf(list, 'review').name).toBe('review');
  });
});

describe('the folder a channel publishes', () => {
  it('passes the pictures and the manifest on to the server, then every path to the page', () => {
    expect(redirectsFile('https://app.example.test')).toBe(
      [
        '/api/pictures/* https://app.example.test/api/pictures/:splat 200',
        '/api/manifest/* https://app.example.test/api/manifest/:splat 200',
        '/* /index.html 200',
        '',
      ].join('\n'),
    );
    expect(redirectsFile(null)).toBe('/* /index.html 200\n');
  });

  it('holds the built files, the page told of its server, and Netlify’s two files', async () => {
    const ran = await prepare('review', '', 'https://docs.example.test/');

    expect(ran).toEqual({
      status: 0,
      lines: ['channel review: ready for the site shop-site'],
      outputs: `ready=true\nsite=shop-site\nserver=https://app.example.test\nenv=ridge\nscript=${SCRIPT}\n`,
    });
    const page = await made('review', 'index.html');
    expect(page).toContain('<meta name="credo-server" content="https://app.example.test">');
    expect(page).toContain('<meta name="credo-body-encoding" content="on">');
    expect(page).toContain('<meta name="credo-docs" content="https://docs.example.test/">');
    expect(page).not.toContain('credo-walks');
    expect(await made('review', 'app.js')).toBe('x');
    expect(await made('review', '_headers')).toContain('X-Robots-Tag: noindex');
    expect(await made('review', '_headers')).toContain('/index.html\n  Cache-Control: no-cache');
    expect(await made('review', '_redirects')).toContain('/api/manifest/*');
    expect(await readFile(join(dir, 'built', 'index.html'), 'utf8')).toBe(BUILT);
  });

  it('says “not set up”, ends green and names no server where the line holds none', async () => {
    const ran = await prepare('bare');

    expect(ran.status).toBe(0);
    expect(ran.lines[0]).toContain('not set up');
    expect(ran.outputs).toBe(`ready=false\nsite=\nserver=\nenv=\nscript=${SCRIPT}\n`);
    expect(await made('bare', 'index.html')).not.toContain('credo-server');
  });

  it('names no script where the page has none, which the step after the publish refuses', async () => {
    await mkdir(join(dir, 'bare-page'));
    await writeFile(join(dir, 'bare-page', 'index.html'), '<html><head></head></html>');
    const ran = await run(
      'review',
      join(dir, 'channels'),
      join(dir, 'bare-page'),
      join(dir, 'none'),
    );
    expect(ran.outputs).toContain('\nscript=\n');
  });

  it('fails with the reason for a channel not listed or a call of another shape', async () => {
    expect(await prepare('live')).toEqual({
      status: 1,
      lines: ['error: no channel live is listed'],
      outputs: '',
    });
    for (const args of [[], ['review'], ['review', 'a', 'b', 'c', '', '', 'extra']]) {
      const ran = await run(...args);
      expect(ran.status).toBe(1);
      expect(ran.lines[0]).toContain('usage: screens');
    }
  });
});
