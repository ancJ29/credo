// What the walk-run.*.test.ts files share: walk/run.sh in a made-up repository, the stand-ins it reads, and how a case runs it.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { afterAll, beforeAll, expect } from 'vitest';

/**
 * `walk/run.sh` in a made-up repository: the bare repo and a worktree beside it as $ROOT_DIR holds
 * them, and stand-ins for the commands the script reads (node, pnpm, ps, uptime). No browser starts:
 * each refusal stops before any act, and `--checks` stops after the reads.
 */
const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const RUN_SH = fileURLToPath(new URL('../../walk/run.sh', import.meta.url));
export const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd,
    encoding: 'utf8',
  });

export let temp: string;
let seed: string;
export let shims: string;
export let chromium: string;
export let pictures: { plain: string; moved: string };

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
/** The tree's list of its base pictures, as GitHub's run writes it: walk/pictures.sha256, committed. */
export function listPictures(tree: string) {
  const lines = execFileSync('find', ['walk/specs', '-name', '*.png'], {
    cwd: tree,
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
    .sort()
    .map(
      (path) =>
        `${createHash('sha256')
          .update(readFileSync(join(tree, path)))
          .digest('hex')}  ${path}\n`,
    );
  writeFileSync(join(tree, 'walk/pictures.sha256'), lines.join(''));
  git(tree, 'add', 'walk/pictures.sha256');
  git(tree, 'commit', '-q', '--allow-empty', '-m', 'the list');
}
/** Registers the stand-ins before the file's cases and removes them after: call once at the top of each walk-run test file. */
export function useStandIns() {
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
  # an order the stand-in forces: the comparison whose label holds SHIM_COMPARE_AFTER starts only once the result line of
  # the one labelled SHIM_COMPARE_FIRST stands in the run's own output (SHIM_RUN_OUT, set by run below). Its end is not
  # enough: its lane prints later, through a prefixer of its own. Bounded, and it fails the run if the line never comes
  if [ -n "$SHIM_COMPARE_AFTER" ]; then
    case "$5" in
      *"$SHIM_COMPARE_AFTER"*)
        i=0; while ! grep -qF "compare $SHIM_COMPARE_FIRST: " "$SHIM_RUN_OUT"; do
          i=$((i + 1)); if [ "$i" -gt 600 ]; then echo "stand-in: the first comparison's lines never came"; exit 1; fi
          sleep 0.1
        done ;;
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
}

export let count = 0;
/** The next number for a name in the run's folder: one count for every file's helpers and cases. */
export const bump = () => count++;
/** What a trunk's `browsers.json` names: both browsers a run uses, at one revision. */
export const trunkBrowsers = (revision: string) =>
  JSON.stringify({
    browsers: [
      { name: 'chromium', revision },
      { name: 'chromium-headless-shell', revision },
    ],
  });
/** A root with a bare repository and one worktree of it, `walk-steady`, clean and with main in. */
export function layout() {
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

export type Setup = Record<string, string>;
/** This process's environment without the runner's own variables (`GITHUB_*`, `RUNNER_*`, `CI`),
 * so a case behaves the same on a GitHub runner and on the Mac: a case that is on a runner says
 * so itself (`GH`). */
export function offRunnerEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(GITHUB_|RUNNER_)/.test(k) && k !== 'CI'),
  );
}
export function run(l: ReturnType<typeof layout>, args: string[], env: Setup = {}) {
  // where a case forces an order between two comparisons, the output goes to a file that the stand-in reads as it grows
  const file = env['SHIM_COMPARE_AFTER'] ? join(mkdtempSync(join(temp, 'out-')), 'out') : '';
  const fd = file ? openSync(file, 'a') : undefined;
  const done = spawnSync('/bin/bash', [join(l.tree, 'walk/run.sh'), ...args], {
    encoding: 'utf8',
    stdio: ['pipe', fd ?? 'pipe', 'pipe'],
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
      SHIM_RUN_OUT: file,
      ...env,
    },
  });
  if (fd !== undefined) closeSync(fd);
  return {
    code: done.status,
    out: (file ? readFileSync(file, 'utf8') : done.stdout) + done.stderr,
  };
}
export const refusedWith = (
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
export const taken = (l: ReturnType<typeof layout>, prune: string, after: number) => ({
  SHIM_PRUNE: prune,
  SHIM_PRUNE_AFTER: String(after),
  SHIM_PRUNE_COUNT: join(l.root, 'prune-count.txt'),
});

/** A browser folder of this test's own, so taking it spares every other test (never the machine's). */
export const ownBrowser = () => {
  const base = join(temp, `pw-own-${count++}`);
  const dir = join(base, 'chromium-1248');
  const shell = join(base, 'chromium_headless_shell-1248');
  mkdirSync(dir, { recursive: true });
  mkdirSync(shell);
  const exe = join(dir, 'chrome');
  writeFileSync(exe, '');
  return { exe, shell };
};
export const walks = ['piece-2', 'admin-lists', 'operator'];
export const folderOf = (out: string) => /^ {2}pictures and results in (.*)$/m.exec(out)?.[1] ?? '';
export const stacks = (out: string) =>
  out
    .split('\n')
    .map((line) => /-- stack \d+\/\d+: .*?(?= \(load)/.exec(line)?.[0])
    .filter((line): line is string => line !== undefined);
export const pictureNames = (folder: string) =>
  execFileSync('find', [folder, '-name', '*.png'], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .map((file) => file.slice(folder.length))
    .sort();
/** A test's own pattern, after the walk's name, left off. */
export const patternOff = (line: string) =>
  line.replace(/^(-- stack \d+\/\d+: [^,]+, [^,]+).*$/, '$1');
/** Every pass holds until `lanes` passes have started: only passes at once get through. */
export const held = (lanes: number) => {
  const dir = mkdtempSync(join(temp, 'hold-'));
  return { SHIM_HOLD_FOR: String(lanes), SHIM_HOLD_DIR: dir };
};
