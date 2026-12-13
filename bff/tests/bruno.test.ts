import { AUTH_HEADER, CLIENT_HEADER, DEVICE_HEADER, PLAIN_KEY_HEADER } from '@credo/shared';
import type { CStorageClient } from '@credo/shared';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import type { RouteOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

/**
 * The back end's Bruno collection stays true to the app: every route has a request and every request
 * names a route that is there. The files are read as text, as the c-storage collection's test does.
 */
const ROOT = new URL('../bruno/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), 'utf8');

/** The one route with no request: the sealed call a page makes, whose body only the page can seal. */
const NO_REQUEST = ['POST /api/request'];

const files = (readdirSync(ROOT, { recursive: true }) as string[]).filter((path) =>
  /\.(yml|gitignore)$/.test(path),
);
const requests = files
  .filter((path) => /^\d\d-[^/]+\/\d\d-[^/]+\.yml$/.test(path))
  .map((path) => {
    const text = read(path);
    const http = text.slice(text.indexOf('\nhttp:'));
    const address = /^ {2}url: "\{\{baseUrl\}\}(.+)"$/m.exec(http)![1];
    const [url, queryText = ''] = address.split('?');
    const queryNames = queryText
      .split('&')
      .map((pair) => pair.split('=')[0])
      .filter(Boolean);
    const queryParams = [
      ...http.matchAll(/- name: (\w+)\n\s+value: "[^"\n]*"\n\s+type: query/g),
    ].map((one) => one[1]);
    const pathParams = [...http.matchAll(/- name: (\w+)\n\s+value: "[^"\n]*"\n\s+type: path/g)].map(
      (one) => one[1],
    );
    return {
      path,
      text,
      key: `${/^ {2}method: (\w+)$/m.exec(http)![1]} ${url}`,
      url,
      pathParams,
      queryNames,
      queryParams,
    };
  });

/** Every route Fastify registers, as it registers it: the app is built, never started. */
function registered(): string[] {
  const routes: RouteOptions[] = [];
  buildApp({
    storage: {} as CStorageClient,
    now: () => 0,
    origin: 'http://localhost',
    serviceKey: 'k',
    logger: false,
    onRoute: (route) => routes.push(route),
  });
  return routes.flatMap((route) =>
    [route.method]
      .flat()
      .filter((method) => method !== 'HEAD')
      .map((method) => `${method} ${route.url}`),
  );
}

/** What one list holds that the other does not, and what it holds twice. */
const difference = (have: string[], want: string[]) => have.filter((one) => !want.includes(one));
const twice = (list: string[]) => list.filter((one, at) => list.indexOf(one) !== at);

/** The names after `name:` between two markers of the collection's file. */
const namesBetween = (text: string, from: string, to: string) => {
  const start = text.indexOf(from);
  return [...text.slice(start, text.indexOf(to, start)).matchAll(/- name: (\S+)/g)].map(
    (one) => one[1],
  );
};

describe('The back end’s Bruno collection', () => {
  const routes = registered().filter((route) => !NO_REQUEST.includes(route));
  const keys = requests.map((one) => one.key);

  it('has a request for every route, and a route for every request', () => {
    expect(NO_REQUEST.every((route) => registered().includes(route))).toBe(true);
    expect({
      'a route with no request': difference(routes, keys).sort(),
      'a request for no route': difference(keys, routes).sort(),
      'a route asked twice': twice(keys).sort(),
    }).toEqual({
      'a route with no request': [],
      'a request for no route': [],
      'a route asked twice': [],
    });
  });

  it('gives every :name of an address its path parameter, and no request one it lacks', () => {
    const wrong = requests.flatMap((one) => {
      const named = [...one.url.matchAll(/:(\w+)/g)].map((name) => name[1]);
      return [
        ...difference(named, one.pathParams).map((name) => `${one.path}: ${name} has none`),
        ...difference(one.pathParams, named).map(
          (name) => `${one.path}: ${name} is not in the address`,
        ),
      ];
    });
    expect(wrong).toEqual([]);
  });

  it('holds every query parameter in the address, as the runner sends the address as it stands', () => {
    const wrong = requests.flatMap((one) => [
      ...difference(one.queryParams, one.queryNames).map(
        (name) => `${one.path}: ${name} is not in the address`,
      ),
      ...difference(one.queryNames, one.queryParams).map(
        (name) => `${one.path}: ${name} has no row`,
      ),
    ]);
    expect(wrong).toEqual([]);
  });

  it('uses only variables an environment, the collection or a script gives', () => {
    const collection = read('opencollection.yml');
    const known = new Set([
      ...[...read('environments/local.yml').matchAll(/^ +(?:- )?name: (\w+)$/gm)].map(
        (one) => one[1],
      ),
      ...namesBetween(collection, '  variables:', '\ndocs:'),
      ...files.flatMap((path) =>
        [...read(path).matchAll(/bru\.setVar\("(\w+)"/g)].map((one) => one[1]),
      ),
    ]);
    const used = files.flatMap((path) =>
      [...read(path).matchAll(/\{\{(\w+)\}\}/g)].map((one) => ({ path, name: one[1] })),
    );
    expect(used.filter((one) => !known.has(one.name))).toEqual([]);
    expect(known.size).toBeGreaterThan(10);
  });

  it('sends the four headers of `shared` once, for every request', () => {
    expect(
      namesBetween(read('opencollection.yml'), '  headers:', '  variables:').map((name) =>
        name.toLowerCase(),
      ),
    ).toEqual([PLAIN_KEY_HEADER, CLIENT_HEADER, DEVICE_HEADER, AUTH_HEADER]);
    expect(
      requests.filter((one) => /name: X-/i.test(one.text.slice(one.text.indexOf('\nhttp:')))),
    ).toEqual([]);
  });

  it('sends the operator’s own handle and device id from the operator’s folder alone', () => {
    const folder = read('09-operator/folder.yml');
    expect(namesBetween(folder, '  headers:', '\ndocs:').map((name) => name.toLowerCase())).toEqual(
      [AUTH_HEADER, DEVICE_HEADER],
    );
    expect(folder).toContain('{{operatorAuthId}}');
    expect(folder).toContain('{{operatorDeviceId}}');
  });

  it('holds no key: the environment’s three keys are secrets Bruno keeps itself, with no value, and no file holds 64 hex characters', () => {
    const local = read('environments/local.yml');
    expect(local).toMatch(/^name: local$/m);
    // A variable's block, whatever the order of its lines (Bruno writes `secret` first).
    const blocks = local
      .slice(local.indexOf('variables:'))
      .split(/\n {2}- /)
      .slice(1)
      .map((block) => block.split('\n').map((line) => line.trim().replace(/^- /, '')));
    for (const name of ['plainKey', 'operatorAuthId', 'operatorDeviceId']) {
      const lines = blocks.filter((block) => block.includes(`name: ${name}`));
      expect(lines, name).toHaveLength(1);
      expect(lines[0], name).toContain('secret: true');
      expect(
        lines[0].filter((line) => line.startsWith('value:') && line !== 'value: ""'),
        name,
      ).toEqual([]);
    }
    // Committed files alone: a git-ignored environment file of the human's own is never read.
    const committed = execFileSync('git', ['ls-files', '.'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    expect(committed).toContain('environments/local.yml');
    expect(committed.filter((path) => /[0-9a-f]{64}/i.test(read(path)))).toEqual([]);
  });

  it('keeps every environment file out of git but local.yml', () => {
    const rules = read('environments/.gitignore')
      .split('\n')
      .filter((line) => line && !line.startsWith('#'));
    expect(rules).toContain('*.yml');
    expect(rules.filter((rule) => rule.startsWith('!'))).toEqual([
      '!*.bru.example',
      '!*.yml.example',
      '!local.yml',
    ]);
  });
});
