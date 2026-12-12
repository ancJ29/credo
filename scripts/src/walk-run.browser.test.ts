import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  useStandIns,
  git,
  trunkBrowsers,
  layout,
  run,
  refusedWith,
  taken,
  ownBrowser,
} from './walk-run-support';
import { describe, expect, it } from 'vitest';

useStandIns();

describe('walk/run.sh when the browser is taken from under the run', () => {
  const committedBases = (l: ReturnType<typeof layout>) => {
    run(l, ['piece-2', '--moved', 'all', '--write']);
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
  };

  it('a pass whose browser is gone does not start, and the run names the prune, its path, its revision and the way back', () => {
    const l = layout();
    const b = ownBrowser();

    const { code, out } = run(l, ['piece-2', '--serial'], {
      SHIM_CHROMIUM: b.exe,
      ...taken(l, b.exe, 1),
    });

    expect(code).toBe(1);
    expect(out).toContain('the browser is gone; the lane stopped before full-1 piece-2');
    expect(out).not.toContain('-- stack 1/1: full-1');
    expect(out).toContain(
      `the browser was removed during the run: the executable ${b.exe} (Chromium r1248) is gone`,
    );
    expect(out).toContain(
      'Restore it: run once: pnpm --filter @credo/walk exec playwright install chromium',
    );
    expect(out).toMatch(/== verdict: red: the browser was removed during the run: the executable /);
    expect(out.indexOf('the browser was removed during the run')).toBeLessThan(
      out.indexOf('== 4/6 the raw count'),
    );
  });

  it('a browser taken between two passes leaves every base picture as it was', () => {
    const l = layout();
    committedBases(l);
    const b = ownBrowser();

    const { code, out } = run(l, ['piece-2', '--serial', '--write', '--moved', 'all'], {
      SHIM_CHROMIUM: b.exe,
      ...taken(l, b.exe, 2),
    });

    expect(code).toBe(1);
    expect(out).toContain('the browser was removed during the run');
    expect(out).toContain('piece-2: not written: the read is red');
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('a headless shell folder gone, the executable still there, is named the same way', () => {
    const l = layout();
    const b = ownBrowser();

    const { code, out } = run(l, ['piece-2', '--serial'], {
      SHIM_CHROMIUM: b.exe,
      ...taken(l, b.shell, 1),
    });

    expect(code).toBe(1);
    expect(out).toContain(
      `the browser was removed during the run: the headless shell folder ${b.shell} (Chromium r1248) is gone`,
    );
  });

  it('a browser taken during the last pass is named in the verdict, before the raw count', () => {
    const l = layout();
    const b = ownBrowser();

    const { code, out } = run(l, ['piece-2', '--serial'], {
      SHIM_CHROMIUM: b.exe,
      // five passes: the fake, then each of the two tests on both stack passes
      ...taken(l, b.exe, 5),
    });

    expect(code).toBe(1);
    expect(out).toContain('-- stack 2/2: full-2, piece-2');
    expect(out).not.toContain('the browser is gone; the lane stopped');
    expect(out.indexOf('the browser was removed during the run')).toBeLessThan(
      out.indexOf('== 4/6 the raw count'),
    );
    expect(out).toMatch(/== verdict: red: the browser was removed during the run/);
  });

  it('a run whose browser stays in place runs every pass and says nothing of a browser', () => {
    const l = layout();
    const b = ownBrowser();

    const { code, out } = run(l, ['piece-2', '--moved', 'all'], { SHIM_CHROMIUM: b.exe });

    expect(code).toBe(0);
    expect(out).toContain('-- stack 2/2: full-2, piece-2');
    expect(out).not.toContain('the browser');
  });
});

describe('walk/run.sh keeps the browser claimed by a path that outlives the worktrees', () => {
  const claimsOf = (exe: string) => join(exe, '..', '..', '.links');
  const core = (l: ReturnType<typeof layout>) =>
    join(realpathSync(l.trunk), 'walk/node_modules/playwright-core');

  it('a green run registers the trunk’s claim once and its header names it and the revision', () => {
    const l = layout();
    const b = ownBrowser();

    const first = run(l, ['piece-2', '--checks'], { SHIM_CHROMIUM: b.exe });
    const second = run(l, ['piece-2', '--checks'], { SHIM_CHROMIUM: b.exe });

    expect(first.code).toBe(0);
    expect(first.out).toContain(`claim ${core(l)} (registered): protects Chromium r1248`);
    expect(second.out).toContain(`claim ${core(l)} (already there): protects Chromium r1248`);
    const files = readdirSync(claimsOf(b.exe));
    expect(files).toEqual([createHash('sha1').update(core(l)).digest('hex')]);
    expect(readFileSync(join(claimsOf(b.exe), files[0]), 'utf8')).toBe(core(l));
  });

  it('a trunk whose browsers.json names another revision refuses the run before any pass', () => {
    const l = layout();
    const b = ownBrowser();
    writeFileSync(join(core(l), 'browsers.json'), trunkBrowsers('1300'));

    refusedWith(
      l,
      ['piece-2'],
      /== refused: unclaimed: the trunk's playwright-core names chromium r1300, this run uses r1248: install there: cd .*main && pnpm install[^;]*$/m,
      { SHIM_CHROMIUM: b.exe },
    );
    expect(existsSync(claimsOf(b.exe))).toBe(false);
  });

  it('a trunk with no readable browsers.json refuses the run before any pass', () => {
    const l = layout();
    const b = ownBrowser();
    rmSync(join(core(l), 'browsers.json'));

    refusedWith(
      l,
      ['piece-2'],
      /== refused: unclaimed: the trunk's playwright-core or its browsers.json cannot be read/,
      {
        SHIM_CHROMIUM: b.exe,
      },
    );
  });

  it('a claim folder that cannot be written is said in one line with the way to write it', () => {
    const l = layout();
    const b = ownBrowser();
    writeFileSync(join(claimsOf(b.exe)), 'a file where the folder should be');

    refusedWith(
      l,
      ['piece-2'],
      /== refused: unclaimed: the claim folder .*\.links cannot be written from here \(\w+\), and nothing else was tried; from a terminal that can write the browser folder, once: bash .*run.sh [a-z0-9-]+ --checks$/m,
      { SHIM_CHROMIUM: b.exe },
    );
  });
});

describe('walk/run.sh takes the second stack pass only when it can matter', () => {
  const CAUSE_FILES = [
    'walk/support.ts',
    'scripts/src/running/pixels.ts',
    'walk/playwright.config.ts',
    'pnpm-lock.yaml',
    'walk/specs/operator.spec.ts',
    'walk/specs/driver.spec.ts',
    'walk/specs/piece-1.spec.ts',
  ];
  /** A tree whose causes can all be read, and whose walks have read 0 once: bases committed, the record written. */
  function settled(walks = ['operator']) {
    const l = layout();
    mkdirSync(join(l.tree, 'walk/specs'), { recursive: true });
    mkdirSync(join(l.tree, 'scripts/src/running'), { recursive: true });
    for (const file of CAUSE_FILES) writeFileSync(join(l.tree, file), `// ${file}\n`);
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'the causes');
    const first = run(l, [...walks, '--moved', 'all', '--write']);
    expect(first.code).toBe(0);
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    return l;
  }
  const recordOf = (l: ReturnType<typeof layout>) =>
    readFileSync(join(l.root, 'logs/steady-walks.txt'), 'utf8');
  const secondPasses = (out: string, walk: string) =>
    out.split('\n').filter((line) => new RegExp(`-- stack \\d+/\\d+: full-2, ${walk}`).test(line))
      .length;

  it('the first run has no record, so every second pass runs and one line a walk is written after a green', () => {
    const l = layout();
    mkdirSync(join(l.tree, 'walk/specs'), { recursive: true });
    for (const file of CAUSE_FILES.slice(0, 2)) {
      mkdirSync(join(l.tree, file, '..'), { recursive: true });
      writeFileSync(join(l.tree, file), 'x\n');
    }

    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'two of the causes');

    const { out, code } = run(l, ['operator', 'driver-deliveries', '--moved', 'all', '--write']);

    expect(code).toBe(0);
    expect(out).toMatch(/second pass, operator: runs \(no record of this walk reading 0 yet\)/);
    expect(out).toMatch(/second pass, driver-deliveries: runs \(no record/);
    expect(out).toMatch(
      /causes of steadiness: browser=chromium-1248,shell-1248; playwright=1\.64\.0; os=15\.1,24B83,/,
    );
    expect(secondPasses(out, 'operator')).toBe(2);
    expect(secondPasses(out, 'driver-deliveries')).toBe(1);
    expect(out).toContain('steady record: 2 walks written');
    const lines = recordOf(l).trim().split('\n');
    expect(lines.map((line) => line.split('\t')[0])).toEqual(['operator', 'driver-deliveries']);
    expect(lines[0]).toMatch(
      /^operator\t\d\d-\d\d \d\d:\d\d\t\/.*\/walks\/run-.*\tbrowser=chromium-1248,shell-1248\tplaywright=1\.64\.0\tos=15\.1,24B83,.*\tconfig=unread\tcapture=[0-9a-f]{40},[0-9a-f]{40}\tdeps=unread\tlanes=4\tspec=unread$/,
    );
  });

  it('nothing moved and the same causes: every second pass is skipped, named apart, and the run is green', () => {
    const l = settled(['operator', 'driver-deliveries']);

    const { out, code } = run(l, ['operator', 'driver-deliveries']);

    expect(out).toMatch(
      /second pass, operator: decided when its pictures are read against the bases/,
    );
    expect(out).toMatch(
      /second pass, operator: not needed \(nothing moved; the same causes since \d\d-\d\d \d\d:\d\d\)/,
    );
    expect(out).toContain('-- compare fake to the bases: operator (load ');
    expect(out).toContain('compare fake to the bases: operator: 2 pictures, 0 moved, 0 new');
    expect(secondPasses(out, 'operator') + secondPasses(out, 'driver-deliveries')).toBe(0);
    expect(out).toContain('second pass not run, apart from the comparisons above:');
    expect(out).toMatch(/\n {4}driver-deliveries: not needed \(nothing moved;/);
    expect(out).not.toContain('full-1 to full-2');
    expect(out).toMatch(/== verdict: green: 4 comparisons, .*; 2 second pass\(es\) not needed/);
    expect(out).toContain('steady record: no walk to write');
    expect(code).toBe(0);
    expect(recordOf(l).trim().split('\n')).toHaveLength(2);
  });

  it('a moved picture on the fake sends that walk’s second pass alone, and so does a new one', () => {
    const l = settled(['operator', 'driver-deliveries']);

    const moved = run(l, ['operator', 'driver-deliveries'], { SHIM_MOVED_IN: 'fake' });

    expect(moved.out).toMatch(
      /second pass, operator: runs \(2 moved, 0 new against the bases, read on the fake\)/,
    );
    expect(moved.out).toMatch(
      /second pass, driver-deliveries: runs \(2 moved, 0 new against the bases, read on the fake\)/,
    );
    expect(secondPasses(moved.out, 'operator')).toBe(2);
    expect(secondPasses(moved.out, 'driver-deliveries')).toBe(1);

    rmSync(join(l.tree, 'walk/specs/driver.spec.ts-snapshots/s3-en-390-driver-full-linux.png'));
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'one base fewer');
    const added = run(l, ['operator', 'driver-deliveries']);

    expect(added.out).toMatch(
      /second pass, driver-deliveries: runs \(0 moved, 1 new against the bases, read on the fake\)/,
    );
    expect(added.out).toMatch(/second pass, operator: not needed/);
    expect(secondPasses(added.out, 'driver-deliveries')).toBe(1);
    expect(secondPasses(added.out, 'operator')).toBe(0);
    expect(added.code).toBe(0);
  });

  it('another build of the OS sends every second pass, naming the cause with both values', () => {
    const l = settled(['operator', 'driver-deliveries']);

    const { out, code } = run(l, ['operator', 'driver-deliveries'], { SHIM_OS_BUILD: '24C1' });

    expect(out).toMatch(
      /second pass, operator: runs \(os 15\.1,24C1,\w+, was 15\.1,24B83,\w+ at \d\d-\d\d \d\d:\d\d\)/,
    );
    expect(out).toMatch(/second pass, driver-deliveries: runs \(os 15\.1,24C1,/);
    expect(secondPasses(out, 'operator')).toBe(2);
    expect(secondPasses(out, 'driver-deliveries')).toBe(1);
    expect(code).toBe(0);
  });

  it('a commit to walk/support.ts sends every second pass, and a commit to one spec sends that walk’s alone', () => {
    const l = settled(['operator', 'driver-deliveries']);
    writeFileSync(join(l.tree, 'walk/specs/driver.spec.ts'), '// the driver walk, moved\n');
    git(l.tree, 'commit', '-qam', 'a step of the driver walk');

    const spec = run(l, ['operator', 'driver-deliveries']);

    expect(spec.out).toMatch(
      /second pass, driver-deliveries: runs \(spec [0-9a-f]{40}, was [0-9a-f]{40} at /,
    );
    expect(spec.out).toMatch(/second pass, operator: decided when/);
    expect(secondPasses(spec.out, 'operator')).toBe(0);
    expect(secondPasses(spec.out, 'driver-deliveries')).toBe(1);

    writeFileSync(join(l.tree, 'walk/support.ts'), '// the capture, moved\n');
    git(l.tree, 'commit', '-qam', 'the capture');
    const support = run(l, ['operator', 'driver-deliveries']);

    expect(support.out).toMatch(
      /second pass, operator: runs \(capture [0-9a-f]{40},[0-9a-f]{40}, was /,
    );
    expect(support.out).toMatch(/second pass, driver-deliveries: runs \(capture /);
    expect(secondPasses(support.out, 'operator')).toBe(2);
    expect(secondPasses(support.out, 'driver-deliveries')).toBe(1);
  });

  it('--steady sends every second pass, and is refused with --bytes', () => {
    const l = settled(['operator']);

    const { out, code } = run(l, ['operator', '--steady']);

    expect(out).toContain('second pass, operator: runs (--steady asked every second pass)');
    expect(secondPasses(out, 'operator')).toBe(2);
    expect(code).toBe(0);
    expect(recordOf(l).trim().split('\n')).toHaveLength(2);
    refusedWith(
      layout(),
      ['operator', '--steady', '--bytes', l.root],
      /== refused: --bytes stands alone: .*--steady/,
    );
  });

  it('piece-1 has no fake: its second pass is decided on its own full-1 against the bases', () => {
    const l = settled(['piece-1']);

    const same = run(l, ['piece-1']);

    expect(same.out).toMatch(
      /second pass, piece-1: decided when its pictures are read against the bases/,
    );
    expect(same.out).toContain(
      'compare full-1 as read for its second pass: piece-1: 2 pictures, 0 moved, 0 new',
    );
    expect(same.out).toMatch(
      /second pass, piece-1: not needed \(nothing moved; the same causes since /,
    );
    expect(secondPasses(same.out, 'piece-1')).toBe(0);
    expect(same.code).toBe(0);

    const moved = run(l, ['piece-1'], { SHIM_MOVED_IN: 'full-1' });

    expect(moved.out).toMatch(
      /second pass, piece-1: runs \(2 moved, 0 new against the bases, read on its full-1\)/,
    );
    expect(secondPasses(moved.out, 'piece-1')).toBe(1);
  });

  it('a walk whose full-1 moved against the bases while its fake did not is red, its second pass not run, and nothing is written', () => {
    const l = settled(['operator']);
    const before = recordOf(l);

    const { out, code } = run(l, ['operator', '--moved', 'all', '--write'], {
      SHIM_MOVED_IN: 'full-1',
    });

    expect(out).toContain('second pass, operator: not needed');
    expect(out).toMatch(
      /red operator: its second pass did not run, but its full-1 moved or added pictures against the bases \(2 0\)/,
    );
    expect(out).toContain('its second pass did not run: operator');
    expect(out).toContain('operator: not written: the read is red');
    expect(code).toBe(1);
    expect(recordOf(l)).toBe(before);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('a red full-1 to full-2 writes no line, and a walk whose causes cannot be read runs every time', () => {
    const l = layout();

    const red = run(l, ['operator', '--moved', 'all', '--write'], { SHIM_MOVED_IN: 'full-2' });

    expect(red.code).toBe(1);
    expect(red.out).toContain('full-1 to full-2: operator');
    expect(red.out).toContain('steady record: no walk to write');
    expect(existsSync(join(l.root, 'logs/steady-walks.txt'))).toBe(false);

    const unread = run(l, ['operator', '--moved', 'all', '--write'], { SHIM_OS_VERSION: '' });

    expect(unread.out).toContain('os=unread');
    expect(unread.code).toBe(0);
    expect(recordOf(l)).toContain('os=unread');
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
    expect(run(l, ['operator'], { SHIM_OS_VERSION: '' }).out).toMatch(
      /second pass, operator: runs \(os could not be read \(was unread at /,
    );
  });
});
