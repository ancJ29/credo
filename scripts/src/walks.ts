import { appendFile, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Box, comparePngs } from './running/pixels';
import { registerClaim } from './running/claim';
import { classifyProcesses, parseProcessList } from './running/strays';

export type Io = {
  stdin: () => Promise<string>;
  out: (line: string) => void;
  /** A process's working folder, for the strays' choice. */
  cwdOf?: (pid: number) => string | undefined;
};

const USAGE =
  'usage: compare <label> <left> <right> [--bases [--allow-retired]] [--bytes] [--moved <screen>,…|all] [--raw <file>] | strays <root> <pid> | claim <browsers-dir> <revision> | steady check <record> | steady write <record> <time> <run folder>';

/** A picture's screen: its name without the language and the width. */
const screenOf = (name: string) => name.replace(/-(en|vi)-\d+\.png$/, '');
/** The tolerance between two passes of one walk (fake to full-1, full-1 to full-2): a picture with at most this many
 * pixels differing reads as the same, about 0.1 % of a 1280 x 800 picture (the header jitter seen was 679 to 833 px).
 * It is named in the verdict with its count, shade and box, never silent; above it the picture is red as before.
 * Against the bases (`--bases`) and with `--bytes` nothing is tolerated. */
export const PASS_TOLERANCE_PIXELS = 1000;
const boxOf = ({ x0, y0, x1, y1 }: Box) => `${x0},${y0} to ${x1},${y1}`;
const pngs = async (dir: string) =>
  (await readdir(dir)).filter((name) => name.endsWith('.png')).sort();

/** `--bytes`: two files are equal only when every byte is; no decoding, so no browser-free doubt. */
async function compareBytes(left: string, right: string) {
  const [a, b] = [await readFile(left), await readFile(right)];
  return a.equals(b)
    ? ({ kind: 'equal' } as const)
    : ({ kind: 'bytes', left: a.length, right: b.length } as const);
}

type Options = {
  bases: boolean;
  bytes: boolean;
  retired: boolean;
  moved: Set<string> | 'all';
  raw?: string;
};

function parseOptions(rest: string[], out: Io['out']): Options | undefined {
  const options: Options = { bases: false, bytes: false, retired: false, moved: new Set() };
  for (let i = 0; i < rest.length; i++) {
    const option = rest[i];
    if (option === '--bases') {
      options.bases = true;
    } else if (option === '--bytes') {
      options.bytes = true;
    } else if (option === '--allow-retired') {
      options.retired = true;
    } else if (option === '--moved' || option === '--raw') {
      const value = rest[++i];
      if (value === undefined) {
        out(option === '--moved' ? '--moved needs a list or all' : '--raw needs a file');
        return undefined;
      }
      if (option === '--raw') options.raw = value;
      else options.moved = value === 'all' ? 'all' : new Set(value.split(','));
    } else {
      out(`unknown option ${option}`);
      return undefined;
    }
  }
  return options;
}

/** Compares the pictures of two folders by name, pixel by pixel. Outside `--bases` a difference of more
 * than PASS_TOLERANCE_PIXELS is red, a smaller one is named as within the tolerance and green. Against the bases (the right side), a picture the bases lack is new and listed, a base no
 * picture matches is red, and a moved picture is red unless its screen is named by `--moved`. */
async function compare(
  label: string,
  left: string,
  right: string,
  options: Options,
  out: Io['out'],
) {
  const [leftNames, rightNames] = [await pngs(left), await pngs(right)];
  const lines: string[] = [];
  const reds: string[] = [];
  const raw: string[] = [];
  let movedCount = 0;
  let withinCount = 0;
  const seen = new Set<string>();
  const movedScreens = new Set<string>();
  let movedReds = 0;
  const allowed = (name: string) =>
    options.bases && (options.moved === 'all' || options.moved.has(screenOf(name)));
  const names = leftNames.filter((name) => rightNames.includes(name));
  for (const name of names) {
    try {
      const difference = options.bytes
        ? await compareBytes(join(left, name), join(right, name))
        : comparePngs(await readFile(join(left, name)), await readFile(join(right, name)));
      seen.add(screenOf(name));
      if (difference.kind === 'equal') continue;
      if (
        difference.kind === 'moved' &&
        !options.bases &&
        difference.pixels <= PASS_TOLERANCE_PIXELS
      ) {
        withinCount++;
        const text = `${difference.pixels} px, shade ${difference.shade}, box ${boxOf(difference.box)}`;
        raw.push(`${label} ${name}: ${text} (within the tolerance)\n`);
        lines.push(
          `  within the tolerance ${name}: ${text} (at most ${PASS_TOLERANCE_PIXELS} px reads the same)`,
        );
        continue;
      }
      movedCount++;
      movedScreens.add(screenOf(name));
      const text =
        difference.kind === 'bytes'
          ? `bytes differ, ${difference.left} against ${difference.right}`
          : difference.kind === 'size'
            ? `size ${difference.left} against ${difference.right}`
            : `${difference.pixels} px, shade ${difference.shade}, box ${boxOf(difference.box)}`;
      raw.push(`${label} ${name}: ${text}\n`);
      if (allowed(name)) {
        lines.push(`  moved ${name}: ${text} (named)`);
      } else {
        lines.push(`  moved ${name}: ${text}`);
        reds.push(`${name} moved`);
        movedReds++;
        if (options.bases) lines.push(`  red ${name} moved and its screen is not named in --moved`);
      }
    } catch (error) {
      lines.push(`  unreadable ${name}: ${(error as Error).message}`);
      reds.push(`${name} unreadable`);
    }
  }
  const newOnes = leftNames.filter((name) => !rightNames.includes(name));
  const lacking = rightNames.filter((name) => !leftNames.includes(name));
  for (const name of newOnes) {
    lines.push(options.bases ? `  new ${name}` : `  only in the left: ${name}`);
    if (!options.bases) reds.push(`${name} only in the left`);
  }
  for (const name of lacking) {
    if (options.bases && options.retired) {
      lines.push(`  retired ${name}`);
      continue;
    }
    lines.push(options.bases ? `  base with no picture: ${name}` : `  only in the right: ${name}`);
    reds.push(`${name} has no counterpart`);
  }
  if (options.moved !== 'all') {
    for (const screen of [...options.moved].sort()) {
      if (!seen.has(screen)) lines.push(`  named, no such screen: ${screen}`);
      else if (!movedScreens.has(screen)) lines.push(`  named, not moved: ${screen}`);
    }
  }
  if (leftNames.length === 0 && rightNames.length === 0) {
    lines.push('  no pictures to compare');
    reds.push('no pictures');
  }
  const unreadable = lines.filter((line) => line.startsWith('  unreadable')).length;
  out(
    `compare ${label}: ${names.length} pictures, ${movedCount} moved, ${newOnes.length} new, ${lacking.length} without a counterpart, ${unreadable} unreadable${withinCount > 0 ? `, ${withinCount} within the tolerance` : ''}`,
  );
  lines.forEach((line) => out(line));
  out(
    reds.length === 0
      ? 'result: green'
      : `result: red: ${reds.length === movedReds ? `${movedReds} moved` : reds.join('; ')}`,
  );
  if (options.raw && raw.length > 0) await appendFile(options.raw, raw.join(''));
  return reds.length === 0 ? 0 : 1;
}

/** One walk's causes of steadiness, from a line on stdin: the walk, then each cause as `name=value`, tab apart. */
type Causes = { walk: string; causes: [string, string][] };
const parseCauses = (text: string): Causes[] =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [walk, ...fields] = line.split('\t');
      return {
        walk,
        causes: fields.map((field) => {
          const at = field.indexOf('=');
          return [field.slice(0, at), field.slice(at + 1)] as [string, string];
        }),
      };
    });

/** `steady check`: for each walk on stdin, whether the record (a walk's last line is its record) shows the same causes
 * when the walk last read 0 between its two stacks. A cause that changed, that was never recorded or that either side
 * could not read ("unread") sends the second pass; the first one found is named with both values. One line a walk:
 * `<walk>`, `skip` or `run`, and the words, tab apart. A missing or unreadable record sends every second pass. */
async function steadyCheck(record: string, input: string, out: Io['out']) {
  const text = await readFile(record, 'utf8').catch(() => '');
  const last = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    const fields = line.split('\t');
    if (fields.length > 3) last.set(fields[0], fields);
  }
  for (const { walk, causes } of parseCauses(input)) {
    const fields = last.get(walk);
    if (!fields) {
      out(`${walk}\trun\tno record of this walk reading 0 yet`);
      continue;
    }
    const before = new Map(
      fields.slice(3).map((f): [string, string] => [f.split('=')[0], f.slice(f.indexOf('=') + 1)]),
    );
    const changed = causes.find(
      ([name, value]) => value === 'unread' || before.get(name) !== value,
    );
    if (!changed) {
      out(`${walk}\tskip\tthe same causes since ${fields[1]}`);
      continue;
    }
    const [name, value] = changed;
    const was = before.get(name);
    const wasText = was === undefined ? 'not recorded' : `was ${was}`;
    out(
      value === 'unread'
        ? `${walk}\trun\t${name} could not be read (${wasText} at ${fields[1]})`
        : `${walk}\trun\t${name} ${value}, ${wasText} at ${fields[1]}`,
    );
  }
  return 0;
}

/** `steady write`: one line a walk on stdin appended to the record: the walk, the time, the run's folder and the causes. */
async function steadyWrite(
  record: string,
  time: string,
  run: string,
  input: string,
  out: Io['out'],
) {
  const lines = parseCauses(input).map(
    ({ walk, causes }) =>
      [walk, time, run, ...causes.map(([n, v]) => `${n}=${v}`)].join('\t') + '\n',
  );
  try {
    await appendFile(record, lines.join(''));
    out(`${lines.length} walks written to ${record}`);
    return 0;
  } catch (error) {
    out(`unwritten: ${(error as Error).message}`);
    return 1;
  }
}

/** The commands `walk/run.sh` calls: `compare`, the raw count of two folders, and `strays`, the
 * leftover processes in a `ps` listing on stdin, and `claim`, the browser claim kept by the trunk (the
 * worktree listing on stdin; exit 1 when it cannot be made true). Exit 0 green, 1 red, 2 a call or a listing it
 * cannot read. */
export async function walksCommand(argv: string[], io: Io): Promise<number> {
  const [command, ...rest] = argv;
  if (command === 'compare' && rest.length >= 3) {
    const options = parseOptions(rest.slice(3), io.out);
    return options ? compare(rest[0], rest[1], rest[2], options, io.out) : 2;
  }
  if (command === 'strays' && rest.length === 2) {
    try {
      const { strays, busy } = classifyProcesses(parseProcessList(await io.stdin()), {
        root: rest[0],
        self: Number(rest[1]),
        cwdOf: io.cwdOf,
      });
      strays.forEach((p) => io.out(`stray ${p.pid} ${p.command}`));
      busy.forEach((p) => io.out(`busy ${p.pid} ${p.command}`));
      return 0;
    } catch (error) {
      io.out(`unreadable: ${(error as Error).message}`);
      return 2;
    }
  }
  if (command === 'claim' && rest.length === 2) {
    try {
      io.out(
        registerClaim({ porcelain: await io.stdin(), browsersDir: rest[0], revision: rest[1] }),
      );
      return 0;
    } catch (error) {
      io.out(`unclaimed: ${(error as Error).message}`);
      return 1;
    }
  }
  if (command === 'steady' && rest[0] === 'check' && rest.length === 2) {
    return steadyCheck(rest[1], await io.stdin(), io.out);
  }
  if (command === 'steady' && rest[0] === 'write' && rest.length === 4) {
    return steadyWrite(rest[1], rest[2], rest[3], await io.stdin(), io.out);
  }
  io.out(USAGE);
  return 2;
}
