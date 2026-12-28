import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  useStandIns,
  listPictures,
  git,
  pictures,
  bump,
  layout,
  type Setup,
  run,
  refusedWith,
} from './walk-run-support';
import { describe, expect, it } from 'vitest';

useStandIns();

describe('walk/run.sh --fake-look: a look on the fakes alone, never the verdict', () => {
  const baseDir = (l: ReturnType<typeof layout>) =>
    join(l.tree, 'walk/specs/operator.spec.ts-snapshots');
  const base = (l: ReturnType<typeof layout>, screen: string) =>
    join(baseDir(l), `${screen}-en-390-operator-full-linux.png`);
  /** A tree whose operator bases are committed: s2 moved from what the fake shows, s3 absent (so new). */
  function looked() {
    const l = layout();
    expect(run(l, ['operator', '--moved', 'all', '--write']).code).toBe(0);
    writeFileSync(base(l, 's2'), readFileSync(pictures.moved));
    rmSync(base(l, 's3'));
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    return l;
  }
  const lookFolder = (l: ReturnType<typeof layout>) => {
    const runs = readdirSync(join(l.root, 'walks')).filter((name) => name.startsWith('run-'));
    return join(l.root, 'walks', runs[runs.length - 1], 'look');
  };
  const record = (l: ReturnType<typeof layout>) => {
    const file = join(l.root, 'logs/steady-walks.txt');
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
  };
  const stackLines = (out: string, phase: string) =>
    out.split('\n').filter((line) => new RegExp(`-- stack \\d+/\\d+: ${phase}`).test(line));

  it('names the moved and the new screen, puts the pairs in the folder, exits 0 and has no verdict, bases and record as they were', () => {
    const l = looked();
    const before = record(l);

    const { out, code } = run(l, ['operator', '--fake-look']);

    expect(code).toBe(0);
    expect(out).toContain(
      '== look: 1 screens moved (s2), 1 new, in 1 walks; on the fake alone, not the verdict',
    );
    expect(out).not.toContain('== verdict:');
    expect(out).toMatch(/== done at /);
    expect(out.trimEnd().split('\n').slice(-2)[0]).toMatch(/^== look: /);
    expect(readdirSync(lookFolder(l)).sort()).toEqual([
      's2-en-390.base.png',
      's2-en-390.fake.png',
      's3-en-390.fake.png',
    ]);
    expect(readFileSync(join(lookFolder(l), 's2-en-390.fake.png'))).toEqual(
      readFileSync(pictures.plain),
    );
    expect(readFileSync(join(lookFolder(l), 's2-en-390.base.png'))).toEqual(
      readFileSync(pictures.moved),
    );
    expect(stackLines(out, 'full-')).toHaveLength(0);
    expect(stackLines(out, 'fake')).toHaveLength(1);
    expect(record(l)).toBe(before);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('with --moved, a moved screen not named is listed apart and the exit stays 0; the named one is not', () => {
    const l = looked();

    const apart = run(l, ['operator', '--fake-look', '--moved', 's3']);

    expect(apart.code).toBe(0);
    expect(apart.out).toContain('moved, not named in --moved (1): s2');
    expect(apart.out).toContain('== look: 1 screens moved (s2), 1 new');

    const named = run(l, ['operator', '--fake-look', '--moved', 's2']);

    expect(named.code).toBe(0);
    expect(named.out).not.toContain('moved, not named');
  });

  it('a look of bases that all agree finds nothing moved', () => {
    const l = layout();
    expect(run(l, ['operator', '--moved', 'all', '--write']).code).toBe(0);
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');

    const { out, code } = run(l, ['operator', '--fake-look']);

    expect(code).toBe(0);
    expect(out).toContain(
      '== look: 0 screens moved, 0 new, in 0 walks; on the fake alone, not the verdict',
    );
    expect(readdirSync(lookFolder(l))).toEqual([]);
  });

  it('a red fake pass exits 1, still with no verdict line', () => {
    const l = looked();

    const { out, code } = run(l, ['operator', '--fake-look'], {
      SHIM_RED_PROJECT: 'operator-fake',
    });

    expect(code).toBe(1);
    expect(out).toMatch(/== look: red: .*fake operator took 0 of 2 tests/);
    expect(out).not.toContain('== verdict:');
    expect(out).toMatch(/== done at /);
  });

  it('is refused with --write, --bytes and --steady, and for a walk that has no fake', () => {
    const l = layout();

    refusedWith(l, ['operator', '--fake-look', '--write'], /== refused: --fake-look is a look/);
    refusedWith(
      l,
      ['operator', '--fake-look', '--bytes', l.root],
      /== refused: --fake-look is a look/,
    );
    refusedWith(l, ['operator', '--fake-look', '--steady'], /== refused: --fake-look is a look/);
    refusedWith(
      l,
      ['piece-1', '--fake-look'],
      /== refused: --fake-look needs a walk that has a fake/,
    );
  });

  it('names piece-1 as left out, runs no stack pass, and the log is its own', () => {
    const l = looked();

    const { out, code } = run(l, ['piece-1', 'operator', '--fake-look']);

    expect(code).toBe(0);
    expect(out).toContain('left out of the look (no fake): piece-1');
    expect(stackLines(out, 'full-')).toHaveLength(0);
    expect(
      readdirSync(join(l.root, 'logs')).filter((name) => name.endsWith('-look.log')),
    ).toHaveLength(1);
  });

  it('builds the fake alone, never the stack', () => {
    const l = looked();
    const log = join(l.root, 'builds.txt');

    const { code } = run(l, ['operator', 'services', '--fake-look'], { SHIM_BUILD_LOG: log });

    expect(code).toBe(0);
    const built = readFileSync(log, 'utf8');
    expect(built).toMatch(/^fake /m);
    expect(built).not.toMatch(/^stack /m);
  });
});

describe('walk/run.sh --only: a part of one walk, never the verdict', () => {
  const baseOf = (l: ReturnType<typeof layout>, screen: string) =>
    join(l.tree, `walk/specs/operator.spec.ts-snapshots/${screen}-en-390-operator-full-linux.png`);
  /** A tree whose operator bases are committed, s2 moved from what the stand-ins show and s3 absent. */
  function looked() {
    const l = layout();
    expect(run(l, ['operator', '--moved', 'all', '--write']).code).toBe(0);
    writeFileSync(baseOf(l, 's2'), readFileSync(pictures.moved));
    rmSync(baseOf(l, 's3'));
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    return l;
  }
  const record = (l: ReturnType<typeof layout>) =>
    readFileSync(join(l.root, 'logs/steady-walks.txt'), 'utf8');
  const lastRun = (l: ReturnType<typeof layout>) => {
    const runs = readdirSync(join(l.root, 'walks')).filter((name) => name.startsWith('run-'));
    return join(l.root, 'walks', runs[runs.length - 1]);
  };
  const passes = (out: string, phase: string) =>
    out.split('\n').filter((line) => new RegExp(`-- stack \\d+/\\d+: ${phase}`).test(line)).length;

  it('with --fake-look runs the matching test on the fake alone and ends as a part, no verdict', () => {
    const l = looked();
    const before = record(l);

    const { out, code } = run(l, ['operator', '--fake-look', '--only', 'screen 2']);

    expect(code).toBe(0);
    expect(out).toContain(
      '== only: 1 of 1 tests green, 1 screens moved (s2), 0 new; a part of operator, on the fake alone, not the verdict',
    );
    expect(out).not.toContain('== verdict:');
    expect(out).not.toContain('== look:');
    expect(out).toMatch(/== done at /);
    expect(passes(out, 'fake')).toBe(1);
    expect(passes(out, 'full-')).toBe(0);
    expect(readdirSync(join(lastRun(l), 'look')).sort()).toEqual([
      's2-en-390.base.png',
      's2-en-390.fake.png',
    ]);
    expect(record(l)).toBe(before);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('alone runs the matching test on the fake and both stack passes, compares, and writes nothing', () => {
    const l = looked();
    const before = record(l);

    const { out, code } = run(l, ['operator', '--only', 'screen 2']);

    expect(code).toBe(0);
    expect(out).toContain(
      '== only: 1 of 1 tests green, 1 screens moved (s2), 0 new; a part of operator, not the verdict',
    );
    expect(out).not.toContain('== verdict:');
    expect(passes(out, 'fake')).toBe(1);
    expect(passes(out, 'full-1')).toBe(1);
    expect(passes(out, 'full-2')).toBe(1);
    expect(out).toContain('compare fake to full-1: operator: 1 pictures, 0 moved');
    expect(out).toContain('compare full-1 to full-2: operator: 1 pictures, 0 moved');
    expect(out).toContain('steady record: none for a part of a walk');
    expect(out).toContain('not asked (--write)');
    expect(record(l)).toBe(before);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('a red test exits 1, with or without --fake-look, still no verdict line', () => {
    const l = looked();

    const full = run(l, ['operator', '--only', 'screen 2'], { SHIM_RED_PROJECT: 'operator-full' });
    const fake = run(l, ['operator', '--fake-look', '--only', 'screen 2'], {
      SHIM_RED_PROJECT: 'operator-fake',
    });

    expect(full.code).toBe(1);
    expect(full.out).toMatch(/== only: red: .*a part of operator, not the verdict/);
    expect(fake.code).toBe(1);
    expect(fake.out).toMatch(/== only: red: .*a part of operator, on the fake alone/);
    for (const { out } of [full, fake]) expect(out).not.toContain('== verdict:');
  });

  it('is refused for no pattern, two walks, --write, --bytes, --steady, and a pattern that matches no test', () => {
    const l = layout();

    refusedWith(l, ['operator', '--only'], /== refused: --only needs a pattern/);
    refusedWith(
      l,
      ['operator', 'driver-deliveries', '--only', 'x'],
      /== refused: --only is a part of one walk: name exactly one walk, not 2/,
    );
    refusedWith(
      l,
      ['operator', '--only', 'x', '--write'],
      /== refused: --only is a part of a walk/,
    );
    refusedWith(
      l,
      ['operator', '--only', 'x', '--bytes', l.root],
      /== refused: --only is a part of a walk/,
    );
    refusedWith(
      l,
      ['operator', '--only', 'x', '--steady'],
      /== refused: --only is a part of a walk/,
    );
    refusedWith(
      l,
      ['operator', '--only', 'nothing'],
      /== refused: Playwright lists no test matching --only nothing for project operator-fake/,
      {
        SHIM_MATCHES: '0',
      },
    );
  });
});

describe('walk/run.sh on a machine that is not the bases’ platform', () => {
  const bases = (l: ReturnType<typeof layout>, screen: string, os = 'linux') =>
    join(l.tree, `walk/specs/operator.spec.ts-snapshots/${screen}-en-390-operator-full-${os}.png`);
  /** A tree whose operator bases are committed, equal to what the stand-ins take. */
  function based() {
    const l = layout();
    mkdirSync(join(l.tree, 'walk/specs/operator.spec.ts-snapshots'), { recursive: true });
    for (const screen of ['s2', 's3'])
      writeFileSync(bases(l, screen), readFileSync(pictures.plain));
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    return l;
  }
  const gone =
    "== refused: the bases are linux's \\(GitHub's runners\\) and this machine is darwin";
  const push = ": the walk's verdict runs on GitHub, a push of candidate";

  it('a verdict run and --write each refuse with exit 2, the line naming the push', () => {
    const l = based();

    refusedWith(l, ['operator'], new RegExp(gone + push), { WALK_OS: 'darwin' });
    refusedWith(l, ['operator', '--moved', 'all', '--write'], new RegExp(gone + push), {
      WALK_OS: 'darwin',
    });
    refusedWith(l, ['operator', '--steady'], new RegExp(gone + push), { WALK_OS: 'darwin' });
  });

  it('--fake-look exits 0 with its tests green and no pair, its line naming the bases’ platform, git clean', () => {
    const l = based();
    // what the fake shows differs from the bases, and still nothing is compared
    writeFileSync(bases(l, 's2'), readFileSync(pictures.moved));
    git(l.tree, 'commit', '-q', '-am', 'a base off');

    const { out, code } = run(l, ['operator', '--fake-look'], { WALK_OS: 'darwin' });

    expect(code).toBe(0);
    expect(out).toContain("the bases are linux's and this machine is darwin: not compared here");
    expect(out).toContain('fake operator: 2 of 2 tests passed');
    expect(out).toContain(
      '== look: 0 screens moved, 0 new, in 0 walks; on the fake alone, not the verdict',
    );
    expect(out).not.toContain('== verdict:');
    expect(out).not.toContain('fake to the bases');
    expect(
      readdirSync(join(l.root, 'walks', readdirSync(join(l.root, 'walks'))[0], 'look')),
    ).toEqual([]);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('--only compares fake to full-1 and full-1 to full-2, and not the bases', () => {
    const l = based();
    writeFileSync(bases(l, 's2'), readFileSync(pictures.moved));
    git(l.tree, 'commit', '-q', '-am', 'a base off');

    const { out, code } = run(l, ['operator', '--only', 'screen 2'], { WALK_OS: 'darwin' });

    expect(code).toBe(0);
    expect(out).toContain('compare fake to full-1: operator');
    expect(out).toContain('compare full-1 to full-2: operator');
    expect(out).toContain('full-1 to the bases: operator: not compared on this machine');
    expect(out).not.toContain('compare full-1 to the bases');
    expect(out).toContain(
      '== only: 1 of 1 tests green, 0 screens moved, 0 new; a part of operator',
    );
    expect(out).not.toContain('== verdict:');
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('--checks refuses a table row whose suffix still names a platform', () => {
    const l = layout();
    const file = join(l.tree, 'walk/run.sh');
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace('-operator-full|66', '-operator-full-darwin|66'),
    );
    git(l.tree, 'commit', '-q', '-am', 'a row the old way');

    refusedWith(
      l,
      ['operator', '--checks'],
      /== refused: the table's seventh column still names a platform for: operator/,
    );
  });
});

describe('walk/run.sh on GitHub: --gh-build, --gh-shard and --gh-join', () => {
  const GH = { GITHUB_ACTIONS: 'true' };
  const bases = (l: ReturnType<typeof layout>, screen: string, os = 'linux') =>
    join(l.tree, `walk/specs/operator.spec.ts-snapshots/${screen}-en-390-operator-full-${os}.png`);
  /** A tree whose operator bases (s2, s3) are committed under `os`, equal to what the stand-ins take. */
  function based(os = 'linux') {
    const l = layout();
    mkdirSync(join(l.tree, 'walk/specs/operator.spec.ts-snapshots'), { recursive: true });
    for (const screen of ['s2', 's3'])
      writeFileSync(bases(l, screen, os), readFileSync(pictures.plain));
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    listPictures(l.tree);
    return l;
  }
  const folderOf = (l: ReturnType<typeof layout>) => join(l.root, 'gh');
  const shardLines = (folder: string, k: number) =>
    readFileSync(join(folder, 'shards', `${k}.txt`), 'utf8')
      .split('\n')
      .filter(Boolean);
  const shardCount = (folder: string) =>
    readdirSync(join(folder, 'shards')).filter((f) => f.endsWith('.txt')).length;
  /** The build, then every shard, each run on its own: what the three jobs do on a runner. */
  function walked(l: ReturnType<typeof layout>, env: Setup = {}, walks = ['operator']) {
    const folder = folderOf(l);
    const built = run(l, ['--gh-build', folder, ...walks], { ...GH, ...env });
    expect(built.code).toBe(0);
    const codes: Array<number | null> = [];
    for (let k = 1; k <= shardCount(folder); k++)
      codes.push(run(l, ['--gh-shard', folder, String(k)], { ...GH, ...env }).code);
    return { folder, codes };
  }

  it('--gh-build and --gh-shard and --gh-join refuse off a runner, and on a machine that is not linux', () => {
    const l = layout();
    const folder = folderOf(l);

    for (const mode of ['--gh-build', '--gh-shard', '--gh-join']) {
      refusedWith(l, [mode, folder, '1'], /runs on a GitHub runner only/);
      refusedWith(l, [mode, folder, '1'], /runs on a GitHub runner only.*this is darwin/, {
        ...GH,
        WALK_OS: 'darwin',
      });
    }
  });

  it('--gh-build builds once, lists, and packs every pass, second passes included, into shards of at most 12, a test’s two stack passes apart', () => {
    const l = layout();
    const folder = folderOf(l);
    const buildLog = join(l.root, 'build.log');

    const { out, code } = run(
      l,
      ['--gh-build', folder, 'operator', 'passkeys', 'team', 'root-password'],
      { ...GH, SHIM_BUILD_LOG: buildLog },
    );

    expect(code).toBe(0);
    expect(readFileSync(buildLog, 'utf8').trim().split('\n')).toEqual([
      `stack ${folder}/build/stack CREDO_BUILD=unset`,
      `fake ${folder}/build/fake CREDO_BUILD=unset`,
    ]);
    expect(out).toContain('operator: operator-full lists 2 tests');
    // four walks, each: a fake, and two tests' stack passes twice = 5 jobs, 20 in all, in 12 shards
    expect(out).toContain('20 jobs in 12 shards');
    expect(out.trimEnd().split('\n').slice(-1)[0]).toBe(
      `[${Array.from({ length: 12 }, (_, i) => i + 1).join(',')}]`,
    );
    expect(shardCount(folder)).toBe(12);
    const where = new Map<string, number[]>();
    let total = 0;
    for (let k = 1; k <= 12; k++)
      for (const line of shardLines(folder, k)) {
        const [phase = '', walk = '', idx = ''] = line.split('\t');
        const key = `${walk} ${idx}`;
        total++;
        if (phase !== 'fake') where.set(key, [...(where.get(key) ?? []), k]);
      }
    expect(total).toBe(20);
    // 4 walks x 2 tests: each test's full-1 and full-2 in two different shards
    expect(where.size).toBe(8);
    for (const shards of where.values()) {
      expect(shards).toHaveLength(2);
      expect(new Set(shards).size).toBe(2);
    }
    expect(readFileSync(join(folder, 'walks.txt'), 'utf8')).toBe(
      'operator\npasskeys\nteam\nroot-password\n',
    );
  });

  it('--gh-build with fewer jobs than 12 makes one shard a job, and a node that is not .node-version’s refuses', () => {
    const l = layout();
    const folder = folderOf(l);

    const { out, code } = run(l, ['--gh-build', folder, 'operator'], GH);

    expect(code).toBe(0);
    expect(out).toContain('5 jobs in 5 shards');
    expect(out.trimEnd().split('\n').slice(-1)[0]).toBe('[1,2,3,4,5]');
    refusedWith(
      l,
      ['--gh-build', join(l.root, 'gh2'), 'operator'],
      /== refused: node is 'v22.1.0', .node-version wants v26.12.1/,
      { ...GH, SHIM_NODE: 'v22.1.0' },
    );
  });

  it('--gh-shard runs exactly its shard’s jobs from the build folder, and writes its results and its pictures’ list', () => {
    const l = based();
    const folder = folderOf(l);
    // 4 walks, 20 jobs, 12 shards: some shard holds two jobs
    expect(
      run(l, ['--gh-build', folder, 'operator', 'passkeys', 'team', 'root-password'], GH).code,
    ).toBe(0);
    const k = [...Array(12).keys()]
      .map((i) => i + 1)
      .find((i) => shardLines(folder, i).length === 2);
    expect(k).toBeDefined();
    const jobs = shardLines(folder, k ?? 0);
    const builtLog = join(l.root, 'built.log');

    const { out, code } = run(l, ['--gh-shard', folder, String(k)], {
      ...GH,
      SHIM_BUILT_LOG: builtLog,
      ImageOS: 'ubuntu24',
      ImageVersion: '20261110.1',
    });

    expect(code).toBe(0);
    expect(out).toContain(`== shard ${k}: 2 jobs`);
    expect(out).toContain(`== shard ${k}: green: 2 passes`);
    const results = readFileSync(join(folder, `results-${k}.txt`), 'utf8')
      .trim()
      .split('\n');
    expect(results).toHaveLength(2);
    expect(results.map((line) => line.split(' ').slice(0, 2).join(' ')).sort()).toEqual(
      jobs.map((line) => line.split('\t').slice(0, 2).join(' ')).sort(),
    );
    // each pass started from the built copy
    for (const line of readFileSync(builtLog, 'utf8').trim().split('\n'))
      expect(line).toMatch(/^(stack|fake) CREDO_BUILT=.*\/build\/(stack|fake) there=yes/);
    expect(
      readFileSync(join(folder, `pictures-${k}.tsv`), 'utf8')
        .split('\n')
        .filter(Boolean).length,
    ).toBeGreaterThan(0);
    expect(out).toContain(`shard ${k} runner: processor `);
    expect(out).toContain('image ubuntu24 20261110.1');
  });

  it('--gh-shard sends a picture that moved, and not one equal to its base', () => {
    const l = based();
    // s3's base is not what the fake takes: moved; s2's is equal
    writeFileSync(bases(l, 's3'), readFileSync(pictures.moved));
    git(l.tree, 'commit', '-q', '-am', 'a base off');
    listPictures(l.tree);
    // a shard reads the list alone: GitHub's checkout holds no picture
    for (const screen of ['s2', 's3']) rmSync(bases(l, screen));
    const folder = folderOf(l);
    expect(run(l, ['--gh-build', folder, 'operator'], GH).code).toBe(0);
    const k = [1, 2, 3, 4, 5].find((i) => shardLines(folder, i)[0]?.startsWith('fake'));

    const { code } = run(l, ['--gh-shard', folder, String(k)], GH);

    expect(code).toBe(0);
    expect(readdirSync(join(folder, 'fake/operator'))).toEqual(['s3-en-390.png']);
    const rows = readFileSync(join(folder, `pictures-${k}.tsv`), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split('\t'));
    expect(rows.map((r) => [r[0], r[1], r[2], r[4]])).toEqual([
      ['fake', 'operator', 's2-en-390.png', 'removed'],
      ['fake', 'operator', 's3-en-390.png', 'kept'],
    ]);
    expect(rows[0]?.[3]).toBe(
      createHash('sha256').update(readFileSync(pictures.plain)).digest('hex'),
    );
  });

  it('--gh-shard exits 1 on a red pass, and 0 on a green one', () => {
    const l = based();

    const { codes } = walked(l, { SHIM_RED_PROJECT: 'operator-full' });

    // the shard of the fake is green, every shard of a stack pass red
    expect(codes.filter((c) => c === 0)).toHaveLength(1);
    expect(codes.filter((c) => c === 1)).toHaveLength(4);
  });

  it('--gh-join reads two shards’ worth of passes green with the Mac’s verdict lines, and puts back a picture it was not sent', () => {
    const l = based();
    const { folder, codes } = walked(l);
    expect(codes.every((c) => c === 0)).toBe(true);
    // every picture equals its base: none was sent
    expect(existsSync(join(folder, 'full-1/operator/s2-en-390.png'))).toBe(false);

    const { out, code } = run(l, ['--gh-join', folder], GH);

    expect(code).toBe(0);
    expect(out).toContain('6 pictures put back from their bases');
    expect(out).toContain('fake operator: 2 of 2 tests passed');
    expect(out).toContain('full-2 operator: 2 of 2 tests passed');
    expect(out).toContain('compare fake to full-1: operator: 2 pictures, 0 moved');
    expect(out).toContain('compare full-1 to full-2: operator: 2 pictures, 0 moved');
    expect(out).toContain('compare full-1 to the bases: operator: 2 pictures, 0 moved, 0 new');
    expect(out).toMatch(/== verdict: green: 3 comparisons, every raw count as asked/);
    expect(out.trimEnd().split('\n').slice(-1)[0]).toMatch(/^== done at /);
    expect(readFileSync(join(folder, 'full-1/operator/s2-en-390.png'))).toEqual(
      readFileSync(pictures.plain),
    );
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('--gh-join reds a picture that differs between the stack passes and keeps both sides in moved/', () => {
    const l = based();
    const { folder } = walked(l, { SHIM_MOVED_IN: 'full-2' });

    const { out, code } = run(l, ['--gh-join', folder], GH);

    expect(code).toBe(1);
    expect(out).toMatch(/== verdict: red: .*full-1 to full-2: operator/);
    expect(out).not.toMatch(/== verdict: green/);
    expect(out.trimEnd().split('\n').slice(-1)[0]).toMatch(/^== done at /);
    const pair = join(folder, 'moved/operator-full-1-full-2');
    expect(readdirSync(join(pair, 'a')).sort()).toEqual(['s2-en-390.png', 's3-en-390.png']);
    expect(readFileSync(join(pair, 'b/s2-en-390.png'))).toEqual(readFileSync(pictures.moved));
  });

  it('--gh-join refuses before the count when a picture of the list is not there, naming it', () => {
    const l = based();
    const { folder } = walked(l);
    rmSync(bases(l, 's3'));

    const { out, code } = run(l, ['--gh-join', folder, '--write'], GH);

    expect(code).toBe(2);
    expect(out).toContain(
      '== missing: walk/specs/operator.spec.ts-snapshots/s3-en-390-operator-full-linux.png',
    );
    expect(out).toMatch(/== refused: 1 of walk\/pictures.sha256's pictures are not here/);
    expect(out).not.toContain('compare ');
    expect(existsSync(join(folder, 'bases'))).toBe(false);
  });

  it('--gh-shard and --gh-join refuse a tree with no list', () => {
    const l = based();
    const { folder } = walked(l);
    rmSync(join(l.tree, 'walk/pictures.sha256'));

    for (const args of [
      ['--gh-shard', folder, '1'],
      ['--gh-join', folder],
    ]) {
      const { out, code } = run(l, args, GH);
      expect(code).toBe(2);
      expect(out).toContain('== refused: no walk/pictures.sha256');
    }
  });

  it('--gh-join with --write writes the green walks’ bases under -linux names, removes the -darwin ones and hands over bases/', () => {
    const l = based('darwin');
    const { folder, codes } = walked(l, { GITHUB_SHA: 'abc123' });
    expect(codes.every((c) => c === 0)).toBe(true);

    const { out, code } = run(l, ['--gh-join', folder, '--write'], { ...GH, GITHUB_SHA: 'abc123' });

    expect(code).toBe(0);
    expect(out).toContain('operator: 2 bases written');
    expect(out).toMatch(/== verdict: green/);
    const dir = 'walk/specs/operator.spec.ts-snapshots';
    expect(readdirSync(join(l.tree, dir)).sort()).toEqual([
      's2-en-390-operator-full-linux.png',
      's3-en-390-operator-full-linux.png',
    ]);
    const handed = join(folder, 'bases');
    expect(readdirSync(join(handed, dir)).sort()).toEqual([
      's2-en-390-operator-full-linux.png',
      's3-en-390-operator-full-linux.png',
    ]);
    expect(
      readFileSync(join(handed, 'removed.txt'), 'utf8').split('\n').filter(Boolean).sort(),
    ).toEqual([
      `${dir}/s2-en-390-operator-full-darwin.png`,
      `${dir}/s3-en-390-operator-full-darwin.png`,
    ]);
    expect(readFileSync(join(handed, 'run.txt'), 'utf8')).toBe('abc123\n');
    // the list holds every base of the tree, and the tree passes it
    expect(readFileSync(join(handed, 'bases.sha256'), 'utf8').trim().split('\n')).toHaveLength(2);
    for (const line of readFileSync(join(handed, 'bases.sha256'), 'utf8').trim().split('\n')) {
      const [sum = '', file = ''] = line.split('  ');
      expect(
        createHash('sha256')
          .update(readFileSync(join(l.tree, file)))
          .digest('hex'),
      ).toBe(sum);
    }
    expect(git(l.tree, 'status', '--porcelain')).toContain('operator-full-linux.png');
  });

  it('--gh-join with --write writes nothing for a red walk', () => {
    const l = based();
    // a base the pictures differ from, so a write would show in the tree
    writeFileSync(bases(l, 's3'), readFileSync(pictures.moved));
    git(l.tree, 'commit', '-q', '-am', 'a base off');
    listPictures(l.tree);
    const { folder } = walked(l, { SHIM_MOVED_IN: 'full-2' });

    const { out, code } = run(l, ['--gh-join', folder, '--write'], GH);

    expect(code).toBe(1);
    expect(out).toContain('operator: not written: the read is red');
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
    expect(readFileSync(join(folder, 'bases/removed.txt'), 'utf8')).toBe('');
    expect(existsSync(join(folder, 'bases/walk'))).toBe(false);
  });
});

describe('walk/run.sh on GitHub, after a red: --only-file, a part’s join, and the ready Walk-only lines', () => {
  const GH = { GITHUB_ACTIONS: 'true' };
  const TITLE = 'a walk on a pc (1280) walks screen 3';
  const PATTERN = 'a walk on a pc \\(1280\\) walks screen 3';
  const bases = (l: ReturnType<typeof layout>, screen: string) =>
    join(l.tree, `walk/specs/operator.spec.ts-snapshots/${screen}-en-390-operator-full-linux.png`);
  /** A tree whose operator bases (s2, s3) are committed, equal to what the stand-ins take. */
  function based() {
    const l = layout();
    mkdirSync(join(l.tree, 'walk/specs/operator.spec.ts-snapshots'), { recursive: true });
    for (const screen of ['s2', 's3'])
      writeFileSync(bases(l, screen), readFileSync(pictures.plain));
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    listPictures(l.tree);
    return l;
  }
  const shardLines = (folder: string) =>
    readdirSync(join(folder, 'shards'))
      .filter((f) => f.endsWith('.txt'))
      .flatMap((f) =>
        readFileSync(join(folder, 'shards', f), 'utf8')
          .split('\n')
          .filter(Boolean),
      )
      .sort();
  const shardCount = (folder: string) =>
    readdirSync(join(folder, 'shards')).filter((f) => f.endsWith('.txt')).length;
  const onlyFile = (l: ReturnType<typeof layout>, ...lines: string[]) => {
    const file = join(l.root, `only-${bump()}.txt`);
    writeFileSync(file, lines.join('\n') + '\n');
    return file;
  };
  /** The build from an only-file, then every shard: what the jobs of a part do on a runner. */
  function partWalked(l: ReturnType<typeof layout>, file: string, env: Setup = {}) {
    const folder = join(l.root, `gh-${bump()}`);
    const built = run(l, ['--gh-build', folder, '--only-file', file], { ...GH, ...env });
    expect(built.code).toBe(0);
    const codes: Array<number | null> = [];
    for (let k = 1; k <= shardCount(folder); k++)
      codes.push(run(l, ['--gh-shard', folder, String(k)], { ...GH, ...env }).code);
    return { folder, codes, built: built.out };
  }
  const lastLine = (out: string) => out.trimEnd().split('\n').slice(-1)[0];

  it('--gh-build --only-file makes exactly the named tests’ jobs, one a shard, and builds only what they need', () => {
    const l = layout();
    const folder = join(l.root, 'gh');
    const buildLog = join(l.root, 'build.log');
    const file = onlyFile(
      l,
      'a line of the message that is not one',
      'Walk-only: admin-lists',
      `Walk-only: operator: ${TITLE}`,
      'Walk-only: admin-lists',
    );

    const { out, code } = run(l, ['--gh-build', folder, '--only-file', file], {
      ...GH,
      SHIM_BUILD_LOG: buildLog,
    });

    expect(code).toBe(0);
    // admin-lists whole: its fake, full-1, full-2; operator's one test: its fake, full-1, full-2: 6 jobs, 6 shards, one a shard
    expect(out).toContain('6 jobs in 6 shards');
    expect(shardCount(folder)).toBe(6);
    expect(shardLines(folder)).toEqual(
      [
        'fake\tadmin-lists\t1\t1\t',
        'full-1\tadmin-lists\t1\t1\t',
        'full-2\tadmin-lists\t1\t1\t',
        `fake\toperator\t1\t1\t${PATTERN}`,
        `full-1\toperator\t1\t1\t${PATTERN}`,
        `full-2\toperator\t1\t1\t${PATTERN}`,
      ].sort(),
    );
    expect(readFileSync(join(folder, 'walks.txt'), 'utf8')).toBe('admin-lists\noperator\n');
    expect(readFileSync(join(folder, 'part.txt'), 'utf8')).toBe(
      'admin-lists\t2\t2\noperator\t1\t1\n',
    );
    expect(out.trimEnd().split('\n').slice(-1)[0]).toBe('[1,2,3,4,5,6]');
    // the services walk is not named: its stack is not built
    expect(readFileSync(buildLog, 'utf8').trim().split('\n')).toEqual([
      `stack ${folder}/build/stack CREDO_BUILD=unset`,
      `fake ${folder}/build/fake CREDO_BUILD=unset`,
    ]);
  });

  it('--gh-build --only-file refuses an unknown walk, a title that matches no test, and one that matches more than one', () => {
    const l = layout();
    const folder = join(l.root, 'gh');

    refusedWith(
      l,
      ['--gh-build', folder, '--only-file', onlyFile(l, 'Walk-only: nowhere')],
      /== refused: unknown walk 'nowhere'/,
      GH,
    );
    refusedWith(
      l,
      ['--gh-build', folder, '--only-file', onlyFile(l, `Walk-only: operator: ${TITLE}`)],
      /== refused: 'a walk on a pc \(1280\) walks screen 3' matches 0 tests of operator/,
      { ...GH, SHIM_MATCHES: '0' },
    );
    refusedWith(
      l,
      ['--gh-build', folder, '--only-file', onlyFile(l, `Walk-only: operator: ${TITLE}`)],
      /== refused: 'a walk on a pc \(1280\) walks screen 3' matches 2 tests of operator/,
      { ...GH, SHIM_MATCHES: '2' },
    );
    refusedWith(
      l,
      ['--gh-build', folder, '--only-file', onlyFile(l, 'nothing to run again here')],
      /== refused: no Walk-only line in /,
      GH,
    );
    expect(existsSync(join(folder, 'shards'))).toBe(false);
  });

  it('--gh-join of a part ends "== only:" and never "== verdict:", writes no base, and exits 0 when its tests passed and no count moved', () => {
    const l = based();
    const { folder, codes } = partWalked(l, onlyFile(l, `Walk-only: operator: ${TITLE}`));
    expect(codes.every((c) => c === 0)).toBe(true);

    const { out, code } = run(l, ['--gh-join', folder], GH);

    expect(code, out).toBe(0);
    expect(out).toContain('operator: 1 of 1 tests passed');
    expect(out).toContain(
      '== only: 1 of 1 tests green; 0 pictures moved between passes, 0 against the bases; a part of the walk, not the verdict',
    );
    expect(out).not.toContain('== verdict:');
    expect(lastLine(out)).toMatch(/^== done at /);
    expect(existsSync(join(folder, 'bases'))).toBe(false);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
    // a part gives no base even when asked
    expect(run(l, ['--gh-join', folder, '--write'], GH).out).toMatch(
      /== refused: a part of the walk writes no base/,
    );
  });

  it('--gh-join of a part exits 1 on a red count between passes, and still no verdict line', () => {
    const l = based();
    const { folder } = partWalked(l, onlyFile(l, `Walk-only: operator: ${TITLE}`), {
      SHIM_MOVED_IN: 'full-2',
    });

    const { out, code } = run(l, ['--gh-join', folder], GH);

    expect(code, out).toBe(1);
    expect(out).toMatch(
      /== only: red: .*full-1 to full-2: operator; 1 of 1 tests green; 1 pictures moved between passes, 0 against the bases; a part of the walk, not the verdict/,
    );
    expect(out).not.toContain('== verdict:');
    expect(existsSync(join(folder, 'bases'))).toBe(false);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
    expect(lastLine(out)).toMatch(/^== done at /);
  });

  describe('the ready lines of a red run', () => {
    /** The whole run of two walks, one with a stack a test (operator) and one with a stack a pass (admin-lists), then its join. */
    function reddened(env: Setup, walks = ['operator', 'admin-lists']) {
      const l = based();
      const folder = join(l.root, 'gh');
      expect(run(l, ['--gh-build', folder, ...walks], { ...GH, ...env }).code).toBe(0);
      for (let k = 1; k <= shardCount(folder); k++)
        run(l, ['--gh-shard', folder, String(k)], { ...GH, ...env });
      const joined = run(l, ['--gh-join', folder], { ...GH, ...env });
      return { l, folder, ...joined };
    }
    const RED_LINES =
      '  ✓  1 [lists-full] › lists.spec.ts:1:1 › a walk on a pc (1280) › walks screen 2 (1ms)\\n' +
      '  1) [lists-full] › lists.spec.ts:1:1 › a walk on a pc (1280) › walks screen 3 ─────────';

    it('name a failed test of a walk with a stack a test and one of a walk with a stack a pass, by their titles exactly', () => {
      const { out, code, folder } = reddened({
        SHIM_RED_PROJECT: 'operator-full:3 lists-full',
        SHIM_RED_LINE: RED_LINES,
      });

      const ready = [`Walk-only: operator: ${TITLE}`, `Walk-only: admin-lists: ${TITLE}`];
      expect(code).toBe(1);
      expect(out).toMatch(/== verdict: red: /);
      expect(readFileSync(join(folder, 'only.txt'), 'utf8').trimEnd().split('\n')).toEqual(ready);
      // printed at the end of the verdict, before "== done"
      const lines = out.trimEnd().split('\n');
      expect(lines.slice(-3)).toEqual(
        [...ready, expect.stringMatching(/^== done at /)].slice(0, 3),
      );
    });

    it('name a walk whose pictures differ between passes whole', () => {
      const { out, code, folder } = reddened({ SHIM_MOVED_IN: 'full-2' }, ['operator']);

      expect(code).toBe(1);
      expect(readFileSync(join(folder, 'only.txt'), 'utf8')).toBe('Walk-only: operator\n');
      expect(out).toMatch(/\nWalk-only: operator\n== done at /);
    });

    it('are read back by --only-file into the same jobs', () => {
      const { l, folder } = reddened({
        SHIM_RED_PROJECT: 'operator-full:3 lists-full',
        SHIM_RED_LINE: RED_LINES,
      });
      const again = join(l.root, 'gh-again');

      const { code } = run(l, ['--gh-build', again, '--only-file', join(folder, 'only.txt')], GH);

      expect(code).toBe(0);
      // each walk's one test: its fake, full-1 and full-2, the title as a pattern
      expect(shardLines(again)).toEqual(
        ['operator', 'admin-lists']
          .flatMap((walk) =>
            ['fake', 'full-1', 'full-2'].map((phase) => `${phase}\t${walk}\t1\t1\t${PATTERN}`),
          )
          .sort(),
      );
      expect(readFileSync(join(again, 'part.txt'), 'utf8')).toBe(
        'operator\t1\t1\nadmin-lists\t1\t1\n',
      );
    });
  });
});
