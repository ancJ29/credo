import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { envNameSchema, PLAIN_ROUTES, serverOriginSchema } from '@credo/shared';
import { pageWithEncoding, pageWithLinks, pageWithServer } from './running/page';

/** The checks a channel may name; each is a step of `.github/workflows/screens.yml`. */
const CHECKS = ['look', 'quick'] as const;
export type Check = (typeof CHECKS)[number];

/** A channel of `ops/screens-channels`: its site, its server and its server's environment are null
 * until they are known. */
export type Channel = {
  name: string;
  site: string | null;
  server: string | null;
  env: string | null;
  check: Check;
};

const USAGE =
  'usage: screens <channel> <ops/screens-channels> <built UI folder> <folder to write> [<walks address> <docs address>]';

/** The channel's line, read by its name: `<name> <site> <server> <env> <check>`, `-` for one not known,
 * blank lines and `#` lines apart. A channel not listed, or a line of another shape, is refused. */
export function channelOf(text: string, name: string): Channel {
  const line = text
    .split('\n')
    .map((each) => each.trim())
    .filter((each) => each !== '' && !each.startsWith('#'))
    .map((each) => each.split(/\s+/))
    .find(([first]) => first === name);
  if (!line) throw new Error(`no channel ${name} is listed`);
  const [, site = '', server = '', env = '', check = '', ...extra] = line;
  const known = (value: string) => (value === '-' ? null : value);
  if (!/^(-|[a-z0-9][a-z0-9-]*)$/.test(site))
    throw new Error(`${name}: the site is no Netlify site name`);
  if (server !== '-' && !serverOriginSchema.safeParse(server).success)
    throw new Error(`${name}: the server is no https:// origin`);
  if (env !== '-' && env !== '' && !envNameSchema.safeParse(env).success)
    throw new Error(`${name}: the env is no environment's name`);
  if (env === '' || !CHECKS.includes(check as Check) || extra.length > 0)
    throw new Error(`${name}: the line is not <name> <site> <server> <env> <check>`);
  return { name, site: known(site), server: known(server), env: known(env), check: check as Check };
}

/** Netlify's `_redirects`: the company's pictures and phone-app description, which the browser asks at
 * the page's own address (`PLAIN_ROUTES`), passed on to the server; every other path is the page. */
export function redirectsFile(server: string | null) {
  const passed =
    server === null
      ? []
      : PLAIN_ROUTES.map(({ url }) => url.slice(0, url.indexOf('/:'))).map(
          (path) => `${path}/* ${server}${path}/:splat 200`,
        );
  return [...passed, '/* /index.html 200', ''].join('\n');
}

/** Netlify's `_headers`: the page is asked again at each visit, and no search engine lists a preview. */
const HEADERS_FILE = [
  '/*',
  '  X-Robots-Tag: noindex',
  '/',
  '  Cache-Control: no-cache',
  '/index.html',
  '  Cache-Control: no-cache',
  '',
].join('\n');

/**
 * Makes the folder a channel publishes from the built UI: the page told of its server and links, with
 * the body encoding on as every deployed page's is, and Netlify's two files. Answers the channel, the
 * page's script (the build's name for it, empty where the page has none) and
 * whether it can be published: it can where its line holds both a site and a server.
 */
async function prepareScreens(args: string[]) {
  const [name, list, built, out, walks, docs, ...extra] = args;
  if (!name || !list || !built || !out || extra.length > 0) throw new Error(USAGE);
  const channel = channelOf(await readFile(list, 'utf8'), name);
  await cp(built, out, { recursive: true });
  const index = join(out, 'index.html');
  const page = pageWithEncoding(await readFile(index, 'utf8'), 'on');
  await writeFile(index, pageWithLinks(pageWithServer(page, channel.server), { walks, docs }));
  await writeFile(join(out, '_redirects'), redirectsFile(channel.server));
  await writeFile(join(out, '_headers'), HEADERS_FILE);
  const script = /\ssrc="(\/assets\/index-[\w-]+\.js)"/.exec(page)?.[1] ?? '';
  return { channel, script, ready: channel.site !== null && channel.server !== null };
}

/** `pnpm screens`: the folder made, and what the workflow reads next written to `outputs`. Returns the
 * exit code. */
export async function screensCommand(
  args: string[],
  io: { out: (line: string) => void; outputs: (lines: string) => Promise<void> },
) {
  try {
    const { channel, script, ready } = await prepareScreens(args);
    await io.outputs(
      [
        `ready=${ready}`,
        `site=${channel.site ?? ''}`,
        `server=${channel.server ?? ''}`,
        `env=${channel.env ?? ''}`,
        `script=${script}`,
        '',
      ].join('\n'),
    );
    io.out(
      ready
        ? `channel ${channel.name}: ready for the site ${channel.site}`
        : `not set up: the channel ${channel.name} has no Netlify site or no server in ops/screens-channels; nothing will be published`,
    );
    return 0;
  } catch (error) {
    io.out(`error: ${(error as Error).message}`);
    return 1;
  }
}
