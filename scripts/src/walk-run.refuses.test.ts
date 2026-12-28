import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  useStandIns,
  listPictures,
  git,
  temp,
  pictures,
  layout,
  run,
  refusedWith,
  walks,
  folderOf,
  stacks,
  pictureNames,
  patternOff,
  held,
} from './walk-run-support';
import { describe, expect, it } from 'vitest';

useStandIns();

describe('walk/run.sh refuses before it acts', () => {
  it('an unknown walk, an unknown option, no walk, and --moved without a list', () => {
    const l = layout();

    refusedWith(l, ['piece-9'], /== refused: unknown walk 'piece-9'/);
    refusedWith(l, ['operator', '--bogus'], /== refused: unknown option --bogus/);
    refusedWith(l, [], /== refused: no walk named/);
    refusedWith(l, ['operator', '--moved'], /== refused: --moved needs a list of screens or all/);
    refusedWith(
      l,
      ['operator', '--moved', '--write'],
      /== refused: --moved needs a list of screens or all/,
    );
  });

  it('a tree that is not clean', () => {
    const l = layout();
    writeFileSync(join(l.tree, 'stray.txt'), 'x');

    const { code, out } = run(l, ['operator']);

    expect(out).toMatch(/== refused: the worktree is not clean: \?\? stray.txt/);
    expect(code).toBe(2);
  });

  it('a merge going', () => {
    const l = layout();
    const head = git(l.tree, 'rev-parse', 'HEAD').trim();
    const gitDir = git(l.tree, 'rev-parse', '--absolute-git-dir').trim();
    writeFileSync(join(gitDir, 'MERGE_HEAD'), `${head}\n`);

    refusedWith(l, ['operator'], /== refused: a merge is going/);
  });

  it('main not merged in', () => {
    const l = layout();
    // main moved on to a commit the worktree does not hold
    const elsewhere = git(l.tree, 'commit-tree', 'HEAD^{tree}', '-m', 'elsewhere').trim();
    git(join(l.root, '.bare'), 'update-ref', 'refs/heads/main', elsewhere);

    refusedWith(l, ['operator'], /== refused: main is not merged into walk-steady/);
  });

  it('a node that is not v26.12.1, and a pnpm that is not the repo’s', () => {
    const l = layout();

    refusedWith(l, ['operator'], /== refused: node is 'v22.1.0'.*expected v26.12.1/, {
      SHIM_NODE: 'v22.1.0',
    });
    refusedWith(
      l,
      ['operator'],
      /== refused: pnpm is '11.0.0', the repo's packageManager wants '12.10.1'/,
      {
        SHIM_PNPM: '11.0.0',
      },
    );
  });

  it('the gate lock, and a load above 12', () => {
    const l = layout();
    mkdirSync(join(l.root, '.gate-lock'));
    refusedWith(l, ['operator'], /== refused: the gate lock .* is there/);
    rmSync(join(l.root, '.gate-lock'), { recursive: true });

    refusedWith(l, ['operator'], /== refused: the Mac's one-minute load is 13.40, above 12/, {
      SHIM_LOAD: '13.40',
    });
  });

  it('a gate lock whose owner is the caller (GATE_HOLDER) is not a stranger’s', () => {
    const l = layout();
    mkdirSync(join(l.root, '.gate-lock'));
    writeFileSync(
      join(l.root, '.gate-lock', 'owner'),
      'pid=4242 id=0a1b2c3d started=2026-11-29 09:00:00 epoch=1 script=/x/one-off.sh log=none\n',
    );

    // another pid in GATE_HOLDER: still a stranger's lock
    refusedWith(l, ['operator'], /== refused: the gate lock .* is there/, { GATE_HOLDER: '4243' });
    // the owner's own pid: passes the lock and meets the next refusal, the load
    refusedWith(l, ['operator'], /== refused: the Mac's one-minute load is 13.40, above 12/, {
      GATE_HOLDER: '4242',
      SHIM_LOAD: '13.40',
    });
    rmSync(join(l.root, '.gate-lock'), { recursive: true });
  });

  it('a Chromium or a headless shell that is not installed', () => {
    const l = layout();

    refusedWith(l, ['operator'], /== refused: Playwright's Chromium is not installed/, {
      SHIM_CHROMIUM: '',
    });
    refusedWith(l, ['operator'], /== refused: Playwright's headless shell is not installed/, {
      SHIM_CHROMIUM: join(temp, 'pw', 'chromium-9999', 'chrome'),
    });
  });

  it('a process list that cannot be read, and a run of credo’s with a live parent', () => {
    const l = layout();

    refusedWith(
      l,
      ['operator'],
      /== refused: the process list could not be read \(ps: ps: Cannot get process list\)/,
      {
        SHIM_PS_FAIL: '1',
      },
    );
    writeFileSync(
      l.ps,
      `  1     0 /sbin/launchd\n 77   300 node ${l.root}/other/node_modules/playwright/cli.js test\n`,
    );
    refusedWith(
      l,
      ['operator'],
      /== refused: another walk, stack or fake of credo's is running \(pids 77\)/,
    );
  });
});

describe('walk/run.sh refuses what it cannot read or match', () => {
  it('no node_modules, a Playwright of another version, and a load it cannot read', () => {
    const l = layout();
    rmSync(join(l.tree, 'node_modules'), { recursive: true });
    refusedWith(l, ['operator'], /== refused: no node_modules in /);
    mkdirSync(join(l.tree, 'node_modules'));

    writeFileSync(
      join(l.tree, 'walk/node_modules/@playwright/test/package.json'),
      '{ "version": "1.70.0" }\n',
    );
    refusedWith(l, ['operator'], /== refused: Playwright is '1.70.0', expected 1.64.x/);
    writeFileSync(
      join(l.tree, 'walk/node_modules/@playwright/test/package.json'),
      '{ "version": "1.64.0" }\n',
    );

    refusedWith(l, ['operator'], /== refused: the Mac's load could not be read from uptime/, {
      SHIM_LOAD_TEXT: '',
    });
  });

  it('a project Playwright lists no test for, and a test whose pattern does not match exactly one', () => {
    const l = layout();

    refusedWith(l, ['operator'], /== refused: Playwright lists no test for project operator-fake/, {
      SHIM_LISTED: '0',
    });
    refusedWith(l, ['operator'], /== refused: the pattern for .* does not match exactly 1 test/, {
      SHIM_MATCHES: '2',
    });
  });

  it('a process list the strays’ choice cannot read', () => {
    const l = layout();
    writeFileSync(l.ps, 'ps: not a listing\n');

    refusedWith(
      l,
      ['operator'],
      /== refused: the process list is not readable: unreadable: .*not a listing/,
    );
  });
});

describe('walk/run.sh --checks', () => {
  it('knows the lists’ walk by its name, its own two projects and its own folder of bases', () => {
    const l = layout();
    writeFileSync(l.ps, '  1     0 /sbin/launchd\n');

    const { code, out } = run(l, ['admin-lists', '--checks']);

    expect(code).toBe(0);
    expect(out).toContain('admin-lists: lists-fake lists 2 tests');
    expect(out).toContain('admin-lists: lists-full lists 2 tests');
    expect(out).toMatch(/== verdict: checks only: nothing was run/);
  });

  it('knows the orders’ walk by its name, its own two projects and its own folder of bases', () => {
    const l = layout();
    writeFileSync(l.ps, '  1     0 /sbin/launchd\n');

    const { code, out } = run(l, ['office-orders', '--checks']);

    expect(code).toBe(0);
    expect(out).toContain('office-orders: orders-fake lists 2 tests');
    expect(out).toContain('office-orders: orders-full lists 2 tests');
    expect(out).toMatch(/== verdict: checks only: nothing was run/);
  });

  it('knows the driver’s walk by its name, its own two projects and its own folder of bases', () => {
    const l = layout();
    writeFileSync(l.ps, '  1     0 /sbin/launchd\n');

    const { code, out } = run(l, ['driver-deliveries', '--checks']);

    expect(code).toBe(0);
    expect(out).toContain('driver-deliveries: driver-fake lists 2 tests');
    expect(out).toContain('driver-deliveries: driver-full lists 2 tests');
    expect(out).toMatch(/== verdict: checks only: nothing was run/);
  });

  it('knows the day’s end walk by its name, its own two projects and its own folder of bases', () => {
    const l = layout();
    writeFileSync(l.ps, '  1     0 /sbin/launchd\n');

    const { code, out } = run(l, ['office-reconcile', '--checks']);

    expect(code).toBe(0);
    expect(out).toContain('office-reconcile: reconcile-fake lists 2 tests');
    expect(out).toContain('office-reconcile: reconcile-full lists 2 tests');
    expect(out).toMatch(/== verdict: checks only: nothing was run/);
  });

  it('lists piece-2’s twelve tests, each pattern matching exactly one, and refuses a pattern that matches two', () => {
    const l = layout();
    writeFileSync(l.ps, '  1     0 /sbin/launchd\n');

    const { code, out } = run(l, ['piece-2', '--checks'], { SHIM_LISTED: '12' });

    expect(code).toBe(0);
    expect(out).toContain('piece-2: fake lists 12 tests');
    expect(out).toContain('piece-2: full lists 12 tests');
    expect(out).toMatch(/== verdict: checks only: nothing was run/);
    refusedWith(
      l,
      ['piece-2', '--checks'],
      /== refused: the pattern for '.*' does not match exactly 1 test/,
      {
        SHIM_LISTED: '12',
        SHIM_MATCHES: '2',
      },
    );
  });

  it('reads everything, names a stray it would stop, acts on nothing and logs every line', () => {
    const l = layout();
    writeFileSync(
      l.ps,
      `  1     0 /sbin/launchd\n 88     1 node ${l.root}/other/node_modules/vitest/vitest.mjs run\n`,
    );

    const { code, out } = run(l, ['piece-2', 'operator', '--checks']);

    expect(code).toBe(0);
    expect(out).toContain(
      'node v26.12.1, pnpm 12.10.1, Playwright 1.64.0, Chromium r1248; load 2.50 (at most 12)',
    );
    expect(out).toContain('piece-2: fake lists 2 tests');
    expect(out).toContain('operator: operator-full lists 2 tests');
    expect(out).toContain('stray 88:');
    expect(out).toMatch(
      /== verdict: checks only: nothing was run \(1 strays would be stopped\)\n== done/,
    );
    expect(existsSync(join(l.root, 'walks'))).toBe(false);
    const logs = readFileSync(join(l.root, 'logs', readdirLog(l)), 'utf8');
    expect(logs).toContain('== done');
  });
});

const readdirLog = (l: ReturnType<typeof layout>) =>
  execFileSync('ls', [join(l.root, 'logs')], { encoding: 'utf8' })
    .trim()
    .split('\n')[0];

describe('walk/run.sh on stand-ins for the stack, the fake and the browser', () => {
  const baseOf = (l: ReturnType<typeof layout>, screen: string) =>
    join(l.tree, `walk/specs/operator.spec.ts-snapshots/${screen}-en-390-operator-full-linux.png`);
  const committed = (l: ReturnType<typeof layout>) => {
    run(l, ['operator', '--moved', 'all', '--write']);
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');
  };

  it('a green read with --write puts the pictures in as bases, and a second run finds every raw count 0', () => {
    const l = layout();

    const first = run(l, ['operator', '--moved', 'all', '--write']);

    expect(first.out).toMatch(/== verdict: green/);
    expect(first.code).toBe(0);
    expect(first.out).toContain('operator: 2 bases written');
    expect(existsSync(baseOf(l, 's2'))).toBe(true);
    expect(existsSync(baseOf(l, 's3'))).toBe(true);
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'bases');

    const second = run(l, ['operator']);

    expect(second.out).toMatch(/== verdict: green/);
    expect(second.out).toContain(
      'compare full-1 to the bases: operator: 2 pictures, 0 moved, 0 new',
    );
    expect(second.code).toBe(0);
    expect(git(l.tree, 'status', '--porcelain')).toBe('');
  });

  it('each comparison of the compare step prints its elapsed time and the Mac’s load before its result', () => {
    const l = layout();

    const { out } = run(l, ['operator', '--moved', 'all', '--write']);

    for (const label of ['fake to full-1', 'full-1 to full-2', 'full-1 to the bases']) {
      const stamp = out.indexOf(`-- compare ${label}: operator (load `);
      expect(stamp).toBeGreaterThan(-1);
      expect(out).toMatch(
        new RegExp(`-- compare ${label}: operator \\(load [0-9.]+; elapsed \\d+m\\d\\ds\\)`),
      );
      expect(out.indexOf(`compare ${label}: operator: `)).toBeGreaterThan(stamp);
    }
  });

  it('a walk with no bases yet reads every picture as new, and --write makes its folder', () => {
    const l = layout();
    const folder = join(l.tree, 'walk/specs/operator-passkeys.spec.ts-snapshots');
    expect(existsSync(folder)).toBe(false);

    const first = run(l, ['passkeys', '--moved', 'all', '--write']);

    expect(first.out).toContain('passkeys: passkeys-full lists 2 tests');
    expect(first.out).toContain(
      'compare full-1 to the bases: passkeys: 0 pictures, 0 moved, 2 new, 0 without a counterpart',
    );
    expect(first.out).toMatch(/== verdict: green/);
    expect(first.code).toBe(0);
    expect(first.out).toContain('passkeys: 2 bases written');
    expect(existsSync(join(folder, 's2-en-390-passkeys-full-linux.png'))).toBe(true);
  });

  it('knows the root password walk by its name, a stack to each test, and makes its folder of bases with --write', () => {
    const l = layout();
    const folder = join(l.tree, 'walk/specs/operator-root-password.spec.ts-snapshots');
    expect(existsSync(folder)).toBe(false);

    const first = run(l, ['root-password', '--moved', 'all', '--write']);

    expect(first.out).toContain('root-password: root-password-fake lists 2 tests');
    expect(first.out).toContain('root-password: root-password-full lists 2 tests');
    expect(first.out).toContain('-- stack 2/2: full-1, root-password');
    expect(first.out).toContain('root-password: 2 bases written');
    expect(first.out).toMatch(/== verdict: green/);
    expect(first.code).toBe(0);
    expect(existsSync(join(folder, 's2-en-390-root-password-full-linux.png'))).toBe(true);
  });

  it('knows the operators walk by the name team, a stack to each test, and makes its folder of bases with --write', () => {
    const l = layout();
    const folder = join(l.tree, 'walk/specs/operator-team.spec.ts-snapshots');
    expect(existsSync(folder)).toBe(false);

    const first = run(l, ['team', '--moved', 'all', '--write']);

    expect(first.out).toContain('team: team-fake lists 2 tests');
    expect(first.out).toContain('team: team-full lists 2 tests');
    expect(first.out).toContain('-- stack 2/2: full-1, team');
    expect(first.out).toContain('team: 2 bases written');
    expect(first.out).toMatch(/== verdict: green/);
    expect(first.code).toBe(0);
    expect(existsSync(join(folder, 's2-en-390-team-full-linux.png'))).toBe(true);
  });

  it('a picture that moves between the two stacks is red and nothing is written', () => {
    const l = layout();

    const { code, out } = run(l, ['operator', '--moved', 'all', '--write'], {
      SHIM_MOVED_IN: 'full-2',
    });

    expect(out).toMatch(/== verdict: red: .*full-1 to full-2: operator/);
    expect(out).toContain('moved s2-en-390.png: 1001 px, shade 1, box 0,0 to 39,25');
    expect(out).toContain('not written: the read is red');
    expect(code).toBe(1);
    expect(existsSync(baseOf(l, 's2'))).toBe(false);
  });

  it('a base that moves is red unless its screen is named in --moved, and then it is allowed', () => {
    const l = layout();
    committed(l);
    const moved = { SHIM_PICTURE: pictures.moved };

    const unnamed = run(l, ['operator'], moved);
    const named = run(l, ['operator', '--moved', 's2,s3'], moved);

    expect(unnamed.out).toMatch(/== verdict: red: .*full-1 to the bases: operator/);
    expect(unnamed.out).toContain('red s2-en-390.png moved and its screen is not named in --moved');
    expect(unnamed.code).toBe(1);
    expect(named.out).toMatch(/== verdict: green/);
    expect(named.code).toBe(0);
  });

  describe('--bytes, run 2 of a full run', () => {
    /** Run 1 with --write, its bases committed; the folder it names for its pictures. */
    const afterRun1 = () => {
      const l = layout();
      const first = run(l, ['operator', '--moved', 'all', '--write']);
      git(l.tree, 'add', '.');
      git(l.tree, 'commit', '-q', '-m', 'bases');
      listPictures(l.tree);
      const folder = /^ {2}pictures and results in (.*)$/m.exec(first.out)?.[1] ?? '';
      expect(folder).not.toBe('');
      return { l, folder };
    };

    it('reads every committed base equal to run 1’s picture: green, every count 0, no browser', () => {
      const { l, folder } = afterRun1();

      const { code, out } = run(l, ['operator', '--bytes', folder]);

      expect(out).toContain(
        'compare run 1 to the bases: operator: 2 pictures, 0 moved, 0 new, 0 without a counterpart, 0 unreadable',
      );
      expect(out).toMatch(/== verdict: green/);
      expect(out).not.toContain('Chromium');
      expect(code).toBe(0);
      expect(git(l.tree, 'status', '--porcelain')).toBe('');
    });

    it('one byte off, or a base or a picture on one side only, is red and named', () => {
      const { l, folder } = afterRun1();
      const base = baseOf(l, 's2');
      writeFileSync(base, Buffer.concat([readFileSync(base), Buffer.from([0])]));
      git(l.tree, 'commit', '-q', '-am', 'a base off by one byte');
      listPictures(l.tree);

      const off = run(l, ['operator', '--bytes', folder]);

      expect(off.code).toBe(1);
      expect(off.out).toContain('moved s2-en-390.png: bytes differ');
      expect(off.out).toMatch(/== verdict: red: .*bytes: operator/);

      rmSync(join(folder, 'full-1/operator/s3-en-390.png'));
      const missing = run(l, ['operator', '--bytes', folder]);

      expect(missing.code).toBe(1);
      expect(missing.out).toContain('only in the right: s3-en-390.png');
    });

    it('stands alone: refused with --write, and refused on a folder that is not there', () => {
      const { l, folder } = afterRun1();

      expect(run(l, ['operator', '--write', '--bytes', folder]).out).toMatch(
        /== refused: --bytes stands alone/,
      );
      expect(run(l, ['operator', '--bytes', join(folder, 'nope')]).out).toMatch(
        /== refused: .* is not a folder/,
      );
    });
  });

  describe('the lanes', () => {
    it('piece-2’s fake and the stack of each of its tests run at once, on four lanes, and the verdict waits for all', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2'], held(4));

      expect(out).toContain('== 3/6 the passes: 4 lane(s) at once');
      for (const n of [1, 2, 3, 4]) expect(out).toMatch(new RegExp(`\\[lane ${n}\\] -- stack `));
      expect(stacks(out).map(patternOff).sort()).toEqual([
        '-- stack 1/1: fake, piece-2',
        '-- stack 1/2: full-1, piece-2',
        '-- stack 1/2: full-2, piece-2',
        '-- stack 2/2: full-1, piece-2',
        '-- stack 2/2: full-2, piece-2',
      ]);
      expect(out).toContain('fake piece-2: 2 of 2 tests passed');
      expect(out).toContain('full-1 piece-2: 2 of 2 tests passed');
      expect(out).toMatch(/== verdict: green/);
      expect(code).toBe(0);
    });

    it('piece-2 on four lanes gives the same stacks and pictures as --serial', () => {
      const four = run(layout(), ['piece-2'], held(4));
      const serial = run(layout(), ['piece-2', '--serial'], held(1));

      expect([four.code, serial.code]).toEqual([0, 0]);
      expect(stacks(four.out).sort()).toEqual(stacks(serial.out).sort());
      expect(pictureNames(folderOf(four.out))).toEqual(pictureNames(folderOf(serial.out)));
    });

    it('the default is four lanes taking the next pass as each is free, and a walk with two passes runs on two', () => {
      const four = run(layout(), walks, held(4));
      const small = run(layout(), ['piece-1']);

      expect(four.out).toContain('== 3/6 the passes: 4 lane(s) at once');
      expect(four.out).toContain('13 passes in order');
      expect(four.out).toMatch(/== verdict: green/);
      expect(four.code).toBe(0);
      expect(small.out).toContain('== 3/6 the passes: 2 lane(s) at once');
      expect(small.code).toBe(0);
    });

    it('--lanes sets the count, and --lanes 2 gives the same passes and pictures as --serial', () => {
      const two = run(layout(), [...walks, '--lanes', '2'], held(2));
      const serial = run(layout(), [...walks, '--serial'], held(1));
      const once = run(layout(), [...walks, '--lanes', '1'], held(1));

      expect(two.out).toContain('== 3/6 the passes: 2 lane(s) at once');
      expect(serial.out).toContain('== 3/6 the passes: 1 lane(s) at once');
      expect(serial.out).not.toContain('[lane');
      expect([two.code, serial.code, once.code]).toEqual([0, 0, 0]);
      expect(stacks(two.out).sort()).toEqual(stacks(serial.out).sort());
      expect(stacks(once.out)).toEqual(stacks(serial.out));
      expect(pictureNames(folderOf(two.out))).toEqual(pictureNames(folderOf(serial.out)));
    });

    it('the passes run in the order: every fake, longest first, then every stack pass, longest first, full-1 before full-2', () => {
      const { out } = run(layout(), [...walks, '--serial']);

      const order = stacks(out).map(patternOff);
      expect(order).toEqual([
        '-- stack 1/1: fake, piece-2',
        '-- stack 1/1: fake, admin-lists',
        '-- stack 1/1: fake, operator',
        ...['full-1', 'full-2'].flatMap((phase) =>
          [1, 2].map((n) => `-- stack ${n}/2: ${phase}, piece-2`),
        ),
        '-- stack 1/1: full-1, admin-lists',
        '-- stack 1/1: full-2, admin-lists',
        ...['full-1', 'full-2'].flatMap((phase) =>
          [1, 2].map((n) => `-- stack ${n}/2: ${phase}, operator`),
        ),
      ]);
    });

    it('--lanes needs a number from 1 to 8, and 0, 9 and a word are refused before any act', () => {
      const l = layout();

      refusedWith(
        l,
        ['piece-2', '--lanes', '0'],
        /== refused: --lanes needs a number from 1 to 8, not '0'/,
      );
      refusedWith(
        l,
        ['piece-2', '--lanes', '9'],
        /== refused: --lanes needs a number from 1 to 8, not '9'/,
      );
      refusedWith(
        l,
        ['piece-2', '--lanes', 'x'],
        /== refused: --lanes needs a number from 1 to 8, not 'x'/,
      );
      refusedWith(l, ['piece-2', '--lanes'], /== refused: --lanes needs a number from 1 to 8$/m);
      refusedWith(
        l,
        ['piece-2', '--bytes', temp, '--lanes', '2'],
        /== refused: --bytes stands alone/,
      );
    });
  });
});
