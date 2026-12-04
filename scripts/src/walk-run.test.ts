import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * `walk/run.sh` in a made-up repository: the bare repo and a worktree beside it as $ROOT_DIR holds
 * them, and stand-ins for the commands the script reads (node, pnpm, ps, uptime). No browser starts:
 * each refusal stops before any act, and `--checks` stops after the reads.
 */
const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const RUN_SH = fileURLToPath(new URL('../../walk/run.sh', import.meta.url));
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd,
    encoding: 'utf8',
  });

let temp: string;
let seed: string;
let shims: string;
let chromium: string;
let pictures: { plain: string; moved: string };

/** A 4x4 RGBA picture, one channel a shade off when `moved`. */
function picture(moved: boolean) {
  const chunk = (type: string, body: Uint8Array) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(40, 0);
  header.writeUInt32BE(40, 4);
  header.set([8, 6, 0, 0, 0], 8);
  // 40 x 40 = 1,600 px; the moved one differs in its first 1,001 pixels, one more than the walk's tolerance between passes
  const rows = Array.from({ length: 40 }, (_, y) =>
    Buffer.from([
      0,
      ...Array.from({ length: 160 }, (_, i) =>
        moved && y * 40 + Math.floor(i / 4) < 1001 && i % 4 === 0 ? 10 : 9,
      ),
    ]),
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', new Uint8Array()),
  ]);
}
beforeAll(() => {
  // the real path: git reports it, and the script’s root is derived from git
  temp = realpathSync(mkdtempSync(join(tmpdir(), 'credo-walk-run-test-')));
  seed = join(temp, 'seed');
  mkdirSync(join(seed, 'walk'), { recursive: true });
  mkdirSync(join(seed, 'scripts'));
  writeFileSync(join(seed, 'scripts/.gitkeep'), '');
  writeFileSync(join(seed, '.gitignore'), 'node_modules/\n');
  writeFileSync(join(seed, 'package.json'), '{ "packageManager": "pnpm@12.10.1" }\n');
  writeFileSync(join(seed, '.node-version'), '26.12.1\n');
  writeFileSync(join(seed, 'walk/run.sh'), readFileSync(RUN_SH));
  git(seed, 'init', '-q', '-b', 'main');
  git(seed, 'add', '.');
  git(seed, 'commit', '-q', '-m', 'seed');

  shims = join(temp, 'shims');
  mkdirSync(shims);
  const shim = (name: string, body: string) => {
    writeFileSync(join(shims, name), `#!/bin/bash\n${body}\n`);
    chmodSync(join(shims, name), 0o755);
  };
  shim(
    'node',
    `if [ "$1" = --version ]; then echo "\${SHIM_NODE:-v26.12.1}"; exit 0; fi
if [ "$1" = --import ]; then case " $* " in *" compare "*" --bases "*) ;; *" compare "*) [ -z "$SHIM_COMPARE_SLEEP" ] || sleep "$SHIM_COMPARE_SLEEP"
  # an order the stand-in forces: the comparison whose label holds SHIM_COMPARE_AFTER starts only once the one holding
  # SHIM_COMPARE_FIRST has ended (it leaves the marker file when node returns); bounded, and it fails the run if it never comes
  if [ -n "$SHIM_COMPARE_AFTER" ]; then
    case "$5" in
      *"$SHIM_COMPARE_AFTER"*)
        i=0; while [ ! -f "$SHIM_COMPARE_MARK" ]; do
          i=$((i + 1)); if [ "$i" -gt 600 ]; then echo "stand-in: the first comparison never ended"; exit 1; fi
          sleep 0.1
        done ;;
      *"$SHIM_COMPARE_FIRST"*) cd "${SCRIPTS}" && "${process.execPath}" "$@"; rc=$?; : > "$SHIM_COMPARE_MARK"; exit $rc ;;
    esac
  fi ;; esac; cd "${SCRIPTS}" && exec "${process.execPath}" "$@"; fi
echo "\${SHIM_CHROMIUM:-}"`,
  );
  shim(
    'pnpm',
    `if [ "$1" = --version ]; then echo "\${SHIM_PNPM:-12.10.1}"; exit 0; fi
if [ "$1" = walk-build ]; then
  # the stand-in build: records the kind, the folder and the stamp, and makes the folder; SHIM_BUILD_RED names a folder whose build ends 1
  [ -z "$SHIM_BUILD_LOG" ] || echo "$3 $4 CREDO_BUILD=\${CREDO_BUILD-unset}" >> "$SHIM_BUILD_LOG"
  [ "$(basename "$4")" != "\${SHIM_BUILD_RED:-none}" ] || { echo "stand-in: the build is red"; exit 1; }
  mkdir -p "$4" && echo built > "$4/built"
  exit 0
fi
if [ "$1" = stack ] || [ "$1" = fake ]; then
  # what the pass is told of its built copy: the kind, the folder, whether it is there, and the stamp
  [ -z "$SHIM_BUILT_LOG" ] || echo "$1 CREDO_BUILT=$CREDO_BUILT there=$([ -f "$CREDO_BUILT/built" ] && echo yes || echo no) CREDO_BUILD=\${CREDO_BUILD-unset}" >> "$SHIM_BUILT_LOG"
  shift 2
  if [ -n "$SHIM_PRUNE" ]; then
    # a pass that ends with the browser taken from under the run, as another project's install does
    "$@"; rc=$?
    n=$(cat "$SHIM_PRUNE_COUNT" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$SHIM_PRUNE_COUNT"
    [ "$n" -lt "\${SHIM_PRUNE_AFTER:-1}" ] || rm -rf "$SHIM_PRUNE"
    exit $rc
  fi
  exec "$@"
fi
case " $* " in *" -g "*) n=\${SHIM_MATCHES:-1} ;; *) n=\${SHIM_LISTED:-2} ;; esac
case " $* " in
  *" --list "*)
    i=1; while [ "$i" -le "$n" ]; do i=$((i + 1)); echo "  [x] › a.spec.ts:1:1 › a walk on a pc (1280) › walks screen $i"; done ;;
  *)
    last=""; for a in "$@"; do last="$a"; done
    [ -z "$SHIM_ARGS_LOG" ] || echo "$*" >> "$SHIM_ARGS_LOG"
    # The trap goes in before the lane counts as held, so the gate lock can only appear once all
    # lanes hold their first TERM. The group's TERM also reaches the lane's tee, and if that dies
    # first the trap's echo would take SIGPIPE and end the holder at once: it ignores SIGPIPE.
    [ -z "$SHIM_HOLD_TERM" ] || trap '' PIPE
    [ -z "$SHIM_HOLD_TERM" ] || trap 'echo "held TERM"; sleep 60; echo "pass done"' TERM
    [ -z "$SHIM_SLEEP_DIR" ] || echo $$ >> "$SHIM_SLEEP_DIR/pids"
    if [ -n "$SHIM_HOLD_FOR" ]; then
      touch "$SHIM_HOLD_DIR/$$"; i=0
      while [ "$(ls "$SHIM_HOLD_DIR" | wc -l)" -lt "$SHIM_HOLD_FOR" ]; do
        i=$((i + 1)); if [ "$i" -gt 100 ]; then echo "  0 passed (held, no other lane started)"; exit 1; fi
        sleep 0.1
      done
    fi
    if [ -n "$SHIM_SLOW_PROJECT" ]; then
      case " $* " in *" --project $SHIM_SLOW_PROJECT "*) sleep "\${SHIM_SLOW_SECS:-2}"; echo "slow pass done" ;; esac
    fi
    if [ -n "$SHIM_RED_PROJECT" ]; then
      # entries "project" or "project:part of the pattern", apart by spaces; SHIM_RED_LINE is what Playwright would have printed
      for red in $SHIM_RED_PROJECT; do
        case " $* " in
          *" --project \${red%%:*} "*)
            sub=""; case "$red" in *:*) sub="\${red#*:}" ;; esac
            case "$last" in *"$sub"*) [ -z "$SHIM_RED_LINE" ] || printf '%b\n' "$SHIM_RED_LINE"; echo "  0 passed"; exit 1 ;; esac ;;
        esac
      done
    fi
    if [ -n "$SHIM_SLEEP_DIR" ]; then
      [ -z "$SHIM_LOCK" ] || mkdir "$SHIM_LOCK" 2>/dev/null
      if [ -n "$SHIM_HOLD_TERM" ]; then
        sleep 20 & wait
        exit 0
      fi
      sleep 20
    fi
    pic="$SHIM_PICTURE"
    case "$CREDO_SHOTS_DIR" in */$SHIM_MOVED_IN/*) pic="$SHIM_PICTURE_MOVED" ;; esac
    mkdir -p "$CREDO_SHOTS_DIR"
    case " $* " in
      *" -g "*) cp "$pic" "$CREDO_SHOTS_DIR/s\${last: -1}-en-390.png"; echo "  $((1 - \${SHIM_PASSED_LESS:-0})) passed (1s)" ;;
      *) cp "$pic" "$CREDO_SHOTS_DIR/s2-en-390.png"; cp "$pic" "$CREDO_SHOTS_DIR/s3-en-390.png"; echo "  $((2 - \${SHIM_PASSED_LESS:-0})) passed (1s)" ;;
    esac ;;
esac`,
  );
  shim(
    'sw_vers',
    'case "$1" in -productVersion) echo "${SHIM_OS_VERSION-15.1}" ;; -buildVersion) echo "${SHIM_OS_BUILD-24B83}" ;; esac',
  );
  shim(
    'uptime',
    'echo " 8:00  2 users${SHIM_LOAD_TEXT-, load averages: ${SHIM_LOAD:-2.50} 3.00 3.00}"',
  );
  shim(
    'ps',
    'if [ -n "$SHIM_PS_FAIL" ]; then echo "ps: Cannot get process list" >&2; exit 1; fi\ncat "$SHIM_PS"',
  );
  pictures = { plain: join(temp, 'plain.png'), moved: join(temp, 'moved.png') };
  writeFileSync(pictures.plain, picture(false));
  writeFileSync(pictures.moved, picture(true));
  chromium = join(temp, 'pw', 'chromium-1248', 'chrome');
  mkdirSync(join(temp, 'pw', 'chromium-1248'), { recursive: true });
  mkdirSync(join(temp, 'pw', 'chromium_headless_shell-1248'));
  writeFileSync(chromium, '');
  // a Chromium whose headless shell is not installed
  mkdirSync(join(temp, 'pw', 'chromium-9999'));
  writeFileSync(join(temp, 'pw', 'chromium-9999', 'chrome'), '');
});
afterAll(() => rmSync(temp, { recursive: true, force: true }));

let count = 0;
/** What a trunk's `browsers.json` names: both browsers a run uses, at one revision. */
const trunkBrowsers = (revision: string) =>
  JSON.stringify({
    browsers: [
      { name: 'chromium', revision },
      { name: 'chromium-headless-shell', revision },
    ],
  });
/** A root with a bare repository and one worktree of it, `walk-steady`, clean and with main in. */
function layout() {
  const root = join(temp, `root-${count++}`);
  mkdirSync(root);
  git(root, 'clone', '-q', '--bare', seed, join(root, '.bare'));
  git(join(root, '.bare'), 'worktree', 'add', '-q', '-b', 'walk-steady', join(root, 'wip'), 'main');
  const tree = join(root, 'wip');
  mkdirSync(join(tree, 'walk/node_modules/@playwright/test'), { recursive: true });
  writeFileSync(
    join(tree, 'walk/node_modules/@playwright/test/package.json'),
    '{ "version": "1.64.0" }\n',
  );
  mkdirSync(join(tree, 'node_modules'));
  // the trunk: main's own worktree, whose install holds the browser claim (revision 1248 unless a test says)
  const trunk = join(root, 'main');
  git(join(root, '.bare'), 'worktree', 'add', '-q', trunk, 'main');
  mkdirSync(join(trunk, 'walk/node_modules/@playwright/test'), { recursive: true });
  writeFileSync(join(trunk, 'walk/node_modules/@playwright/test/index.js'), '');
  mkdirSync(join(trunk, 'walk/node_modules/playwright-core'));
  writeFileSync(join(trunk, 'walk/node_modules/playwright-core/package.json'), '{}\n');
  writeFileSync(
    join(trunk, 'walk/node_modules/playwright-core/browsers.json'),
    trunkBrowsers('1248'),
  );
  const ps = join(root, 'ps.txt');
  writeFileSync(ps, '  1     0 /sbin/launchd\n 20     1 /bin/zsh\n');
  return { root, tree, trunk, ps };
}

type Setup = Record<string, string>;
/** This process's environment without the runner's own variables (`GITHUB_*`, `RUNNER_*`, `CI`),
 * so a case behaves the same on a GitHub runner and on the Mac: a case that is on a runner says
 * so itself (`GH`). */
function offRunnerEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(GITHUB_|RUNNER_)/.test(k) && k !== 'CI'),
  );
}
function run(l: ReturnType<typeof layout>, args: string[], env: Setup = {}) {
  const done = spawnSync('/bin/bash', [join(l.tree, 'walk/run.sh'), ...args], {
    encoding: 'utf8',
    env: {
      ...offRunnerEnv(),
      NVM_DIR: join(temp, 'no-nvm'),
      PATH: `${shims}:/usr/bin:/bin`,
      TMPDIR: process.env['TMPDIR'] ?? tmpdir(),
      SHIM_PS: l.ps,
      SHIM_CHROMIUM: chromium,
      SHIM_PICTURE: pictures.plain,
      SHIM_PICTURE_MOVED: pictures.moved,
      SHIM_MOVED_IN: 'none',
      // the stand-ins are the bases' platform unless a case says it is another machine
      WALK_OS: 'linux',
      ...env,
    },
  });
  return { code: done.status, out: done.stdout + done.stderr };
}
const refusedWith = (
  l: ReturnType<typeof layout>,
  args: string[],
  reason: RegExp,
  env: Setup = {},
) => {
  const { code, out } = run(l, args, env);
  expect(out).toMatch(reason);
  expect(code).toBe(2);
  // nothing was acted on: no folder of results, no base touched
  expect(existsSync(join(l.root, 'walks'))).toBe(false);
  expect(git(l.tree, 'status', '--porcelain')).toBe('');
};

/** The browser taken after `after` passes: what the stand-in pnpm does with it. */
const taken = (l: ReturnType<typeof layout>, prune: string, after: number) => ({
  SHIM_PRUNE: prune,
  SHIM_PRUNE_AFTER: String(after),
  SHIM_PRUNE_COUNT: join(l.root, 'prune-count.txt'),
});

/** A browser folder of this test's own, so taking it spares every other test (never the machine's). */
const ownBrowser = () => {
  const base = join(temp, `pw-own-${count++}`);
  const dir = join(base, 'chromium-1248');
  const shell = join(base, 'chromium_headless_shell-1248');
  mkdirSync(dir, { recursive: true });
  mkdirSync(shell);
  const exe = join(dir, 'chrome');
  writeFileSync(exe, '');
  return { exe, shell };
};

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
    const walks = ['piece-2', 'admin-lists', 'operator'];
    const folderOf = (out: string) => /^ {2}pictures and results in (.*)$/m.exec(out)?.[1] ?? '';
    const stacks = (out: string) =>
      out
        .split('\n')
        .map((line) => /-- stack \d+\/\d+: .*?(?= \(load)/.exec(line)?.[0])
        .filter((line): line is string => line !== undefined);
    const pictureNames = (folder: string) =>
      execFileSync('find', [folder, '-name', '*.png'], { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean)
        .map((file) => file.slice(folder.length))
        .sort();
    /** A test's own pattern, after the walk's name, left off. */
    const patternOff = (line: string) =>
      line.replace(/^(-- stack \d+\/\d+: [^,]+, [^,]+).*$/, '$1');
    /** Every pass holds until `lanes` passes have started: only passes at once get through. */
    const held = (lanes: number) => {
      const dir = mkdtempSync(join(temp, 'hold-'));
      return { SHIM_HOLD_FOR: String(lanes), SHIM_HOLD_DIR: dir };
    };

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
      const log = join(temp, `args-${count++}.log`);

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
      while (s.pids().length < 3) await new Promise((resolve) => setTimeout(resolve, 100));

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
  const push = ": the walk's verdict runs on GitHub, a push of exp-walk";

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
    const file = join(l.root, `only-${count++}.txt`);
    writeFileSync(file, lines.join('\n') + '\n');
    return file;
  };
  /** The build from an only-file, then every shard: what the jobs of a part do on a runner. */
  function partWalked(l: ReturnType<typeof layout>, file: string, env: Setup = {}) {
    const folder = join(l.root, `gh-${count++}`);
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
