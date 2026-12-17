import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  useStandIns,
  git,
  temp,
  shims,
  chromium,
  pictures,
  count,
  bump,
  layout,
  offRunnerEnv,
  run,
  taken,
  ownBrowser,
  walks,
  folderOf,
  stacks,
  held,
} from './walk-run-support';
import { describe, expect, it } from 'vitest';
import { until } from './until-support';

useStandIns();

describe('walk/run.sh on stand-ins for the stack, the fake and the browser', () => {
  describe('the lanes', () => {
    it('each pass writes Playwright’s output into a folder of its own in the run’s', () => {
      const l = layout();
      const log = join(temp, `args-${count}.log`);

      const { out } = run(l, walks, { SHIM_ARGS_LOG: log });

      const outputs = readFileSync(log, 'utf8')
        .split('\n')
        .map((line) => /--output (\S+)/.exec(line)?.[1])
        .filter((dir): dir is string => dir !== undefined);
      expect(outputs.length).toBe(stacks(out).length);
      expect(new Set(outputs).size).toBe(outputs.length);
      for (const dir of outputs) expect(dir.startsWith(`${folderOf(out)}/pw/`)).toBe(true);
    });

    it('two tests of one walk in two lanes write two out files and two Playwright folders, named by the job', () => {
      const l = layout();
      const log = join(temp, `args-${bump()}.log`);

      const { out, code } = run(l, ['operator'], { ...held(2), SHIM_ARGS_LOG: log });

      const outFiles = readdirSync(join(folderOf(out), 'out'))
        .filter((name) => !name.startsWith('build-'))
        .sort();
      expect(outFiles).toEqual([
        'fake-operator-1.out',
        'full-1-operator-2.out',
        'full-1-operator-3.out',
        'full-2-operator-4.out',
        'full-2-operator-5.out',
      ]);
      const outputs = readFileSync(log, 'utf8')
        .split('\n')
        .map((line) => /--output (\S+)/.exec(line)?.[1]?.split('/pw/')[1])
        .filter((dir): dir is string => dir !== undefined);
      expect(outputs.sort()).toEqual(outFiles.map((name) => name.replace(/\.out$/, '')));
      expect(code).toBe(0);
    });

    /** A base of a walk's folder, as it is on disk. */
    const baseFile = (l: ReturnType<typeof layout>, spec: string, suffix: string, screen: string) =>
      join(l.tree, `walk/specs/${spec}-snapshots/${screen}-en-390${suffix}.png`);

    it('a walk whose own reads are green has its bases written though another walk is red', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2', 'admin-lists', '--moved', 'all', '--write'], {
        SHIM_RED_PROJECT: 'lists-full',
      });

      expect(out).toContain('piece-2: 2 bases written');
      expect(out).toContain('admin-lists: not written: the read is red');
      expect(existsSync(baseFile(l, 'piece-2.spec.ts', '-full-linux', 's2'))).toBe(true);
      expect(existsSync(baseFile(l, 'lists.spec.ts', '-lists-full-linux', 's2'))).toBe(false);
      expect(code).toBe(1);
    });

    it('a red walk’s bases stay as they were, and the run still ends red, exit 1', () => {
      const l = layout();
      const kept = baseFile(l, 'lists.spec.ts', '-lists-full-linux', 's2');
      mkdirSync(join(l.tree, 'walk/specs/lists.spec.ts-snapshots'), { recursive: true });
      writeFileSync(kept, 'the base as it was');
      git(l.tree, 'add', '.');
      git(l.tree, 'commit', '-q', '-m', 'a base');

      const { code, out } = run(l, ['piece-2', 'admin-lists', '--moved', 'all', '--write'], {
        SHIM_RED_PROJECT: 'lists-full',
      });

      expect(readFileSync(kept, 'utf8')).toBe('the base as it was');
      expect(out).toMatch(/== verdict: red: .*full-1 admin-lists took 0 of 2 tests/);
      expect(code).toBe(1);
    });

    it('the services walk’s build that cannot be read ends the run red before any build or pass, and no base is written', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2', 'services', '--moved', 'all', '--write'], {
        SHIM_BUILD_LOG: join(l.root, 'builds.log'),
      });

      expect(out).toMatch(
        /== verdict: red: the fake's build could not be read from shared\/src\/demo.ts; no pass ran/,
      );
      expect(out).not.toContain('-- stack');
      expect(existsSync(join(l.root, 'builds.log'))).toBe(false);
      expect(existsSync(baseFile(l, 'piece-2.spec.ts', '-full-linux', 's2'))).toBe(false);
      expect(code).toBe(1);
    });

    it('a lane’s red pass leaves the other lanes to finish, and the verdict names it', () => {
      const l = layout();

      const { code, out } = run(l, walks, { ...held(3), SHIM_RED_PROJECT: 'lists-full' });

      expect(out).toContain('full-2 piece-2: 2 of 2 tests passed');
      expect(out).toContain('full-2 operator: 2 of 2 tests passed');
      expect(out).toMatch(/== verdict: red: .*full-1 admin-lists took 0 of 2 tests/);
      expect(out).toContain('== done');
      expect(code).toBe(1);
    });

    const rawLines = (out: string) =>
      readFileSync(join(folderOf(out), 'raw.txt'), 'utf8')
        .split('\n')
        .filter(Boolean);

    it('a walk’s two comparisons start when its last pass ends: their lines come before the join’s header', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2', 'admin-lists'], held(2));

      const joined = out.indexOf('== 4/6 the raw count');
      for (const walk of ['piece-2', 'admin-lists']) {
        for (const label of ['fake to full-1', 'full-1 to full-2']) {
          const at = out.indexOf(`compare ${label}: ${walk}: `);
          expect(at).toBeGreaterThan(-1);
          expect(at).toBeLessThan(joined);
          expect(out.indexOf(`-- compare ${label}: ${walk} (load `)).toBeLessThan(at);
        }
        expect(out.indexOf(`compare full-1 to the bases: ${walk}: `)).toBeGreaterThan(joined);
      }
      expect(out).toMatch(/\[lane \d\] compare fake to full-1: piece-2: /);
      expect(code).toBe(0);
    });

    it('a fast walk’s count lines land while a slow walk is still in its passes', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2', 'admin-lists'], {
        ...held(2),
        SHIM_SLOW_PROJECT: 'lists-full',
        SHIM_SLOW_SECS: '6',
      });

      const fast = out.indexOf('compare full-1 to full-2: piece-2: ');
      const slowEnded = out.lastIndexOf('slow pass done');
      expect(fast).toBeGreaterThan(-1);
      expect(slowEnded).toBeGreaterThan(-1);
      expect(fast).toBeLessThan(out.indexOf('slow pass done'));
      expect(code).toBe(0);
    });

    it('a walk’s comparisons wait for every one of its passes, whichever lane ran it, and start once', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2'], {
        ...held(4),
        SHIM_SLOW_PROJECT: 'full',
        SHIM_SLOW_SECS: '4',
      });

      // the four stack passes (two tests, two passes; the slow ones) are done, on four lanes, before the first comparison starts
      expect(out.match(/slow pass done/g)).toHaveLength(4);
      const first = out.indexOf('-- compare fake to full-1: piece-2 (load ');
      expect(first).toBeGreaterThan(out.lastIndexOf('slow pass done'));
      for (const label of ['fake to full-1', 'full-1 to full-2']) {
        expect(out.match(new RegExp(`compare ${label}: piece-2: `, 'g'))).toHaveLength(1);
      }
      expect(out.indexOf('compare full-1 to full-2: piece-2: ')).toBeLessThan(
        out.indexOf('== 4/6'),
      );
      expect(code).toBe(0);
    });

    it('raw.txt and the verdict read in the walks’ order, whichever lane counted first', () => {
      const l = layout();

      const { code, out } = run(l, ['piece-2', 'admin-lists'], {
        ...held(2),
        SHIM_MOVED_IN: 'fake',
        // by construction, not by the clock: piece-2's comparison starts only once admin-lists' has ended
        SHIM_COMPARE_AFTER: 'fake to full-1: piece-2',
        SHIM_COMPARE_FIRST: 'fake to full-1: admin-lists',
        SHIM_COMPARE_MARK: join(temp, `compare-first-${Date.now()}`),
      });

      expect(code).toBe(1);
      const raw = rawLines(out);
      expect(raw.map((line) => line.split(': ').slice(0, 2).join(': '))).toEqual([
        'fake to full-1: piece-2 s2-en-390.png',
        'fake to full-1: piece-2 s3-en-390.png',
        'fake to full-1: admin-lists s2-en-390.png',
        'fake to full-1: admin-lists s3-en-390.png',
      ]);
      const verdict = out.slice(out.indexOf('== 6/6 the verdict'));
      expect(verdict.indexOf('fake to full-1: piece-2')).toBeLessThan(
        verdict.indexOf('fake to full-1: admin-lists'),
      );
      expect(out).toMatch(
        /== verdict: red: .*fake to full-1: piece-2; .*fake to full-1: admin-lists/,
      );
      // the lane that counted first (admin-lists, the quick one) printed its lines first
      expect(out.indexOf('compare fake to full-1: admin-lists: ')).toBeLessThan(
        out.indexOf('compare fake to full-1: piece-2: '),
      );
    });

    it('a walk whose lane stopped before its last pass is counted at the join, as before', () => {
      const l = layout();
      const b = ownBrowser();

      const { code, out } = run(l, ['piece-2', '--serial'], {
        SHIM_CHROMIUM: b.exe,
        ...taken(l, b.exe, 1),
      });

      const joined = out.indexOf('== 4/6 the raw count');
      // no picture of a pass that never started: the comparison is made and read red here, at the join
      expect(out.indexOf('-- compare fake to full-1: piece-2 (load ')).toBeGreaterThan(joined);
      expect(out.indexOf('-- compare full-1 to full-2: piece-2 (load ')).toBeGreaterThan(joined);
      expect(out).toMatch(/== verdict: red: .*fake to full-1: piece-2; full-1 to full-2: piece-2/);
      expect(code).toBe(1);
    });

    it('a comparison that runs past the bound is stopped, read red, and the run goes on to the verdict', () => {
      const l = layout();
      const began = Date.now();

      const { code, out } = run(l, ['piece-2'], { SHIM_COMPARE_SLEEP: '6', WALK_COUNT_MAX: '1' });

      expect(out).toContain('the comparison did not end in 1 s and was stopped');
      expect(out).toMatch(/== verdict: red: .*fake to full-1: piece-2; full-1 to full-2: piece-2/);
      expect(out).toContain('== done');
      expect(code).toBe(1);
      expect(Date.now() - began).toBeLessThan(40_000);
    });

    /** Passes that sleep: the pids the stand-in recorded, and which of them still live. */
    const sleeping = () => {
      const dir = mkdtempSync(join(temp, 'sleep-'));
      const pids = () =>
        existsSync(join(dir, 'pids'))
          ? readFileSync(join(dir, 'pids'), 'utf8').split('\n').filter(Boolean).map(Number)
          : [];
      const alive = (pid: number) => {
        try {
          process.kill(pid, 0);
          return true;
        } catch {
          return false;
        }
      };
      return {
        env: { SHIM_SLEEP_DIR: dir, SHIM_HOLD_FOR: '3', SHIM_HOLD_DIR: join(dir, 'hold') },
        pids,
        left: () => pids().filter(alive),
      };
    };

    it('the gate lock appearing stops every lane at once, the verdict lands, nothing is left running', () => {
      const l = layout();
      const s = sleeping();
      mkdirSync(join(s.env.SHIM_HOLD_DIR));
      const began = Date.now();

      const { code, out } = run(l, [...walks, '--lanes', '3'], {
        ...s.env,
        SHIM_LOCK: join(l.root, '.gate-lock'),
      });

      expect(out).toMatch(/== verdict: red: the gate lock .* appeared; every lane was stopped/);
      expect(out).toContain('== done');
      expect(code).toBe(1);
      expect(Date.now() - began).toBeLessThan(12_000);
      expect(s.pids()).toHaveLength(3);
      expect(s.left()).toEqual([]);
    });

    it('a pass that holds the first TERM is waited for, then killed at 10 seconds, nothing is left running', () => {
      const l = layout();
      const s = sleeping();
      mkdirSync(join(s.env.SHIM_HOLD_DIR));
      const began = Date.now();

      const { code, out } = run(l, [...walks, '--lanes', '3'], {
        ...s.env,
        SHIM_HOLD_TERM: 'yes',
        SHIM_LOCK: join(l.root, '.gate-lock'),
      });

      expect(out).toMatch(/== verdict: red: the gate lock .* appeared; every lane was stopped/);
      expect(out).toContain('== done');
      expect(code).toBe(1);
      expect(Date.now() - began).toBeGreaterThan(9_000);
      expect(Date.now() - began).toBeLessThan(30_000);
      expect(s.pids()).toHaveLength(3);
      expect(s.left()).toEqual([]);
    });

    it('a stopped lane’s last lines still reach the log, and the shell adds no unprefixed "Terminated" line', () => {
      const l = layout();
      const s = sleeping();
      mkdirSync(join(s.env.SHIM_HOLD_DIR));

      const { out } = run(l, [...walks, '--lanes', '3'], {
        ...s.env,
        SHIM_LOCK: join(l.root, '.gate-lock'),
      });

      expect(out).not.toMatch(/^Terminated/m);
      expect(out).toMatch(/\[lane 1\] .*interrupted|\[lane 1\] .*exited/);
    });

    it('a Ctrl-C stops every lane, the verdict lands with 130, nothing is left running', async () => {
      const l = layout();
      const s = sleeping();
      mkdirSync(join(s.env.SHIM_HOLD_DIR));
      const child = spawn('/bin/bash', [join(l.tree, 'walk/run.sh'), ...walks, '--lanes', '3'], {
        env: {
          ...offRunnerEnv(),
          NVM_DIR: join(temp, 'no-nvm'),
          PATH: `${shims}:/usr/bin:/bin`,
          SHIM_PS: l.ps,
          SHIM_CHROMIUM: chromium,
          SHIM_PICTURE: pictures.plain,
          SHIM_PICTURE_MOVED: pictures.moved,
          SHIM_MOVED_IN: 'none',
          WALK_OS: 'linux',
          ...s.env,
        },
        detached: true,
      });
      let out = '';
      child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()));
      const ended = new Promise<number | null>((resolve) => child.on('close', resolve));
      await until(() => s.pids().length >= 3, 100);

      // as the terminal does: the signal goes to the script's whole process group
      process.kill(-(child.pid ?? 0), 'SIGINT');

      expect(await ended).toBe(130);
      expect(out).toMatch(/== verdict: red: interrupted at .*nothing of credo's is left running/);
      expect(out).toContain('== done');
      expect(s.left()).toEqual([]);
      expect(existsSync(join(folderOf(out), 'build'))).toBe(false);
    });
  });

  it('a pass whose tests did not all pass is red, whatever the pictures say', () => {
    const l = layout();

    const { code, out } = run(l, ['operator', '--moved', 'all'], { SHIM_PASSED_LESS: '1' });

    expect(code).toBe(1);
    expect(out).toMatch(/== verdict: red: fake operator took 1 of 2 tests/);
  });
});

describe('walk/run.sh builds once and starts every pass from the copy', () => {
  const folderOf = (out: string) => /^ {2}pictures and results in (.*)$/m.exec(out)?.[1] ?? '';
  /** The services walk reads the build its fake shows from shared/src/demo.ts: a tree that holds one. */
  const stamped = (l: ReturnType<typeof layout>) => {
    mkdirSync(join(l.tree, 'shared/src'), { recursive: true });
    writeFileSync(
      join(l.tree, 'shared/src/demo.ts'),
      "export const DEMO_SERVICES = {\n  build: 'a1b2c3d4e5f6',\n};\n",
    );
    git(l.tree, 'add', '.');
    git(l.tree, 'commit', '-q', '-m', 'the demo build');
  };
  const lines = (file: string) => readFileSync(file, 'utf8').split('\n').filter(Boolean);

  it('builds the stack, the services’ stamped stack and the fake once, one line says so before the first pass, and every pass starts from its own folder', () => {
    const l = layout();
    stamped(l);
    const builds = join(l.root, 'builds.log');
    const passes = join(l.root, 'passes.log');

    const { code, out } = run(l, ['piece-2', 'services', '--serial'], {
      SHIM_BUILD_LOG: builds,
      SHIM_BUILT_LOG: passes,
    });

    const folder = folderOf(out);
    expect(lines(builds)).toEqual([
      `stack ${folder}/build/stack CREDO_BUILD=unset`,
      `stack ${folder}/build/services CREDO_BUILD=a1b2c3d4e5f6`,
      `fake ${folder}/build/fake CREDO_BUILD=unset`,
    ]);
    expect(out.match(/built once: /g)).toHaveLength(1);
    expect(out.indexOf('built once: stack, services, fake')).toBeLessThan(out.indexOf('== 3/6'));
    expect(out.indexOf('built once: ')).toBeLessThan(out.indexOf('-- stack'));
    const twice = (line: string) => [line, line];
    const told = (kind: string, name: string, stamp: string) =>
      `${kind} CREDO_BUILT=${folder}/build/${name} there=yes CREDO_BUILD=${stamp}`;
    expect(lines(passes).sort()).toEqual(
      [
        ...twice(told('fake', 'fake', 'unset')),
        // piece-2 runs a stack a test: two tests on each of its two stack passes
        ...twice(told('stack', 'stack', 'unset')),
        ...twice(told('stack', 'stack', 'unset')),
        ...twice(told('stack', 'services', 'a1b2c3d4e5f6')),
      ].sort(),
    );
    expect(out).toMatch(/== verdict: green/);
    expect(code).toBe(0);
    // the run's folder keeps the pictures, not the copy
    expect(existsSync(join(folder, 'build'))).toBe(false);
    expect(existsSync(join(folder, 'full-1/piece-2'))).toBe(true);
  });

  it('builds only what the walks need, and an ambient CREDO_BUILD is not passed on', () => {
    const l = layout();
    stamped(l);
    const builds = join(l.root, 'builds.log');

    const first = run(l, ['piece-1'], { SHIM_BUILD_LOG: builds, CREDO_BUILD: 'ambient' });
    const folder = folderOf(first.out);
    expect(lines(builds)).toEqual([`stack ${folder}/build/stack CREDO_BUILD=unset`]);
    rmSync(builds);

    const second = run(l, ['services'], { SHIM_BUILD_LOG: builds });
    const again = folderOf(second.out);
    expect(lines(builds)).toEqual([
      `stack ${again}/build/services CREDO_BUILD=a1b2c3d4e5f6`,
      `fake ${again}/build/fake CREDO_BUILD=unset`,
    ]);
    expect([first.code, second.code]).toEqual([0, 0]);
  });

  it('a build that ends red ends the run red before any pass, its text shown, and no copy is left', () => {
    const l = layout();

    const { code, out } = run(l, ['piece-2'], { SHIM_BUILD_RED: 'fake' });

    expect(out).toContain('built stack: exit 0');
    expect(out).toContain('    stand-in: the build is red');
    expect(out).toMatch(/== verdict: red: the fake build exited 1, so no pass ran/);
    expect(out).not.toContain('-- stack');
    expect(out).toContain('== done');
    expect(code).toBe(1);
    expect(existsSync(join(folderOf(out), 'build'))).toBe(false);
  });

  it('the copy is gone after a red run too', () => {
    const l = layout();

    const { code, out } = run(l, ['admin-lists'], { SHIM_RED_PROJECT: 'lists-full' });

    expect(code).toBe(1);
    expect(out).toContain('== done');
    expect(existsSync(join(folderOf(out), 'build'))).toBe(false);
    expect(existsSync(join(folderOf(out), 'full-1/admin-lists'))).toBe(true);
  });
});
