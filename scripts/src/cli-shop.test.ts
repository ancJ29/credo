import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runStack } from './cli';
import { type KindShop, makeKindShop } from './kind-shop';
import { type Artifacts, withStack } from './stack';

/** `pnpm stack` under `DEMO_FILL=kind:<key>`, the stack and the making stood in for: `kind-shop.test.ts` makes a shop. */
vi.mock('./stack', () => ({ withStack: vi.fn(), builtArtifacts: vi.fn() }));
vi.mock('./kind-shop', () => ({ makeKindShop: vi.fn() }));

const SHOP: KindShop = {
  code: 'shop-x',
  name: 'Shop',
  rootName: 'root',
  rootPassword: 'a password',
  people: [],
  limits: { customer: 'c', orders: ['o'], deliveries: ['d'] },
  empty: { code: 'empty-x', rootName: 'root', rootPassword: 'another password' },
};
const STACK = {
  url: 'http://localhost:1',
  activityTarget: { audit: { url: 'http://127.0.0.1:1', key: 'k' } },
};

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-cli-shop-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));
beforeEach(() => {
  vi.mocked(makeKindShop).mockReset().mockResolvedValue(SHOP);
  vi.mocked(withStack)
    .mockReset()
    .mockImplementation((_artifacts, use) => use(STACK as never));
});

const printed: string[] = [];
const out = (line: string) => void printed.push(line);
const build = vi.fn(() => Promise.resolve({} as Artifacts));
const run = (command: string[], fill: string) => {
  printed.length = 0;
  return runStack(command, build, out, { fill });
};
const writing = (file: string) => [
  '--',
  process.execPath,
  '-e',
  `require('fs').writeFileSync(${JSON.stringify(file)}, process.env.CREDO_SHOP ?? 'none')`,
];

describe('pnpm stack under DEMO_FILL=kind:<key>', () => {
  it('refuses a kind there is none of by name, the kinds listed, before anything is built', async () => {
    build.mockClear();

    expect(await run(['--', 'true'], 'kind:nothing')).toBe(2);

    expect(printed).toEqual([
      'error: DEMO_FILL names no kind "nothing"; the kinds: demo, cloth, flowers, hardware, sportswear',
    ]);
    expect(build).not.toHaveBeenCalled();
  });

  it('refuses a fill that is neither the demo’s own nor a kind, naming it', async () => {
    build.mockClear();

    expect(await run(['--', 'true'], 'tomorrow')).toBe(2);

    expect(printed).toEqual(['error: DEMO_FILL must be around-today, not "tomorrow"']);
    expect(build).not.toHaveBeenCalled();
  });

  it('gives the command both companies in CREDO_SHOP, one JSON line, and the demo company as it is', async () => {
    const file = join(dir, 'shop');

    expect(await run(writing(file), 'kind:sportswear')).toBe(0);

    expect(await readFile(file, 'utf8')).toBe(JSON.stringify(SHOP));
    expect(vi.mocked(makeKindShop).mock.calls[0][1].key).toBe('sportswear');
    // the days say how far they are where the command's own lines go
    expect(vi.mocked(makeKindShop).mock.calls[0][2]).toBe(out);
    expect(vi.mocked(withStack).mock.calls[0][2]).toMatchObject({ demoFill: false });
    expect(printed.join('\n')).not.toContain('password');
  });

  it('makes no shop and gives no CREDO_SHOP under the demo’s own fill', async () => {
    const file = join(dir, 'demo');

    expect(await run(writing(file), 'around-today')).toBe(0);

    expect(await readFile(file, 'utf8')).toBe('none');
    expect(makeKindShop).not.toHaveBeenCalled();
    expect(vi.mocked(withStack).mock.calls[0][2]).toMatchObject({ demoFill: true });
  });

  it('ends with 1 and the reason where the making fails, the command not started', async () => {
    vi.mocked(makeKindShop).mockRejectedValue(new Error('no room'));
    const file = join(dir, 'never');

    expect(await run(writing(file), 'kind:sportswear')).toBe(1);

    expect(printed).toContain('error: the shop was not made: no room');
    await expect(readFile(file, 'utf8')).rejects.toThrow('ENOENT');
  });

  it('with no command, says where each of the two companies is signed in to', async () => {
    printed.length = 0;
    const running = runStack([], build, out, { fill: 'kind:sportswear' });
    await vi.waitFor(() => expect(printed).toContain('Ctrl-C takes it all down'));
    process.emit('SIGINT');

    expect(await running).toBe(0);
    for (const { code, rootPassword } of [SHOP, SHOP.empty]) {
      expect(printed).toContain(
        `${STACK.url}/login?client-code=${code}: sign in as root with the password ${rootPassword}`,
      );
    }
  });
});
