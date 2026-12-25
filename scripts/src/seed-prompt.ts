import type { DemoKind } from '@credo/shared/demo-kinds';

/** A call the app refused, or a prompt answered with something no good. */
export class Stop extends Error {
  constructor(
    message: string,
    readonly status: 1 | 2 | 130,
    /** The app's status where the app refused a call. */
    readonly http?: number,
  ) {
    super(message);
  }
}

/** What an area is given to add its part: the sealed call, the reader of an answer, the root's handle, the lines. */
export type SeedCtx = {
  call: (method: string, path: string, auth: string | null, body?: unknown) => Promise<unknown>;
  read: <T>(
    schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
    json: unknown,
    what: string,
  ) => T;
  auth: string;
  out: (line: string) => void;
  /** Read and say what would be added; no call that writes. */
  check: boolean;
  /** The areas of the run: a check reads what an area ahead of it would add (the settings' prices, the products the stock records). */
  areas: readonly string[];
  /** Whether the company manages inventory (`stockOn` of its settings, read once after the sign-in): the stock area records nothing where it does not. */
  stockOn: boolean;
  /** The kind of company the run fills: what each area adds. */
  kind: DemoKind;
  /** The password each person the staff area adds is given (`--same-password`, this machine alone); none leaves them as the app makes them. */
  samePassword?: string;
  /** What the company holds under the kind's own names is brought to the entry (`--refresh`, this machine alone). */
  refresh?: boolean;
  /** How many each area added so far, set where an area has begun to add. */
  tally: {
    settings?: number;
    staff?: number;
    customers?: number;
    products?: number;
    stock?: number;
    flow?: number;
  };
};

/** What a terminal gives a prompt: the keys in, the text out. */
export type Terminal = {
  input: Pick<NodeJS.ReadStream, 'on' | 'off' | 'resume' | 'pause'> & {
    setRawMode?: (mode: boolean) => unknown;
    isTTY?: boolean;
  };
  output: { write: (text: string) => unknown; isTTY?: boolean; rows?: number; columns?: number };
  /** TERM is `dumb`: no screen to draw on. */
  dumb?: boolean;
};

/** One line of the checkbox question: the value it gives back and the words a person reads. */
export type PickItem = { value: string; words: string };

const ESC = String.fromCharCode(27);
const ESCAPES = new RegExp(`${ESC}\\[[0-9;]*[A-Za-z~]`, 'g');
const KEYS = new RegExp(`${ESC}\\[[0-9;]*[A-Za-z~]|${ESC}|[\\s\\S]`, 'g');
const LIMIT_MS = 5 * 60_000;
/** The screen's lines beside the items: the title, the group's name, the keys and the message. */
const FRAME_LINES = 4;

type Key = 'up' | 'down' | 'space' | 'all' | 'enter' | 'stop' | `${number}` | null;

/** A key of the checkbox question: the arrows (and j, k), space, 1 to 9, a, Enter; q, Esc (alone), Ctrl-C and Ctrl-D stop. */
function keyOf(token: string, alone: boolean): Key {
  if (token === `${ESC}[A` || token === `${ESC}[D` || token === 'k') return 'up';
  if (token === `${ESC}[B` || token === `${ESC}[C` || token === 'j') return 'down';
  if (token === ESC) return alone ? 'stop' : null;
  if (token === '\r' || token === '\n') return 'enter';
  if (token === 'q' || token === '\x03' || token === '\x04') return 'stop';
  if (token === ' ') return 'space';
  if (token === 'a') return 'all';
  return /^[1-9]$/.test(token) ? (token as `${number}`) : null;
}

const cut = (text: string, width: number) =>
  text.length <= width ? text : `${text.slice(0, width - 1)}…`;

/** The question's lines, each cut so it never wraps. */
function screen(
  items: readonly PickItem[],
  checked: readonly boolean[],
  cursor: number,
  message: string,
  until: string,
  width: number,
): string[] {
  const w = Math.max(10, width - 1);
  return [
    cut(`What to add? Waits until ${until}, then stops.`, w),
    cut('Areas', w),
    ...items.map((item, at) =>
      cut(`${at === cursor ? '>' : ' '} [${checked[at] ? 'x' : ' '}] ${at + 1} ${item.words}`, w),
    ),
    cut(`arrows move · space tick · 1-${items.length} a line · a all/none · Enter · q stop`, w),
    cut(message, w),
  ];
}

const clock = (at: Date) => at.toTimeString().slice(0, 8);

/**
 * One prompt session for every question of a run, over a terminal's keys read raw while a question
 * is open: Enter ends the answer and the rest of what arrived with it (a pasted block's later lines) is
 * dropped unseen; Backspace takes back what was typed and never the question; a secret is not shown;
 * Ctrl-C, Ctrl-D and the end of the input end the run as `stopped` (exit 130). `pick` is the checkbox
 * question of one group, drawn over its own lines on the same terminal, with every item ticked at first:
 * Enter with nothing ticked stays and says so, no answer within five minutes is exit 2, no terminal
 * (not a TTY, TERM dumb or a window of too few rows) is exit 2 naming `--areas`. Every way out puts
 * the terminal back, and `close` gives it back at the end.
 */
export function openPrompt({ input, output, dumb }: Terminal) {
  let open: { secret: boolean; text: string; done: (answer: string | null) => void } | null = null;
  let choice: ((chunk: string) => void) | null = null;
  let ended = false;
  const finish = (answer: string | null) => {
    const asked = open!;
    open = null;
    input.setRawMode?.(false);
    output.write('\n');
    asked.done(answer);
  };
  const onData = (chunk: Buffer | string) => {
    if (choice !== null) return choice(chunk.toString());
    if (open === null) return;
    for (const key of chunk.toString().replace(ESCAPES, '')) {
      if (key === '\r' || key === '\n') return finish(open.text);
      if (key === '\x03' || key === '\x04') return finish(null);
      if (key === '\x7f' || key === '\b') {
        if (open.text !== '') {
          open.text = [...open.text].slice(0, -1).join('');
          if (!open.secret) output.write('\b \b');
        }
      } else if (key >= ' ') {
        open.text += key;
        if (!open.secret) output.write(key);
      }
    }
  };
  const onEnd = () => {
    ended = true;
    if (choice !== null) return choice('\x04');
    if (open !== null) finish(null);
  };
  input.on('data', onData);
  input.on('end', onEnd);
  const question = (text: string, secret: boolean) =>
    new Promise<string>((resolve, reject) => {
      const stopped = () => reject(new Stop('stopped', 130));
      if (ended) return stopped();
      output.write(`${text} `);
      input.setRawMode?.(true);
      input.resume();
      open = {
        secret,
        text: '',
        done: (answer) => (answer === null ? stopped() : resolve(answer)),
      };
    });
  const pick = (
    items: readonly PickItem[],
    {
      now = () => new Date(),
      limitMs = LIMIT_MS,
      command = 'pnpm seed',
    }: { now?: () => Date; limitMs?: number; command?: string } = {},
  ) =>
    new Promise<string[]>((resolve, reject) => {
      if (ended) return reject(new Stop('stopped', 130));
      const names = items.map((item) => item.value).join(',');
      const noTerminal = (why: string) =>
        reject(new Stop(`${why}; give the areas: ${command} --areas ${names}`, 2));
      if (
        input.isTTY !== true ||
        output.isTTY !== true ||
        dumb === true ||
        typeof input.setRawMode !== 'function'
      ) {
        return noTerminal('no terminal to draw the question in');
      }
      const tty = input as typeof input & { setRawMode: (mode: boolean) => unknown };
      const height = items.length + FRAME_LINES;
      if (output.rows !== undefined && output.rows < height + 1) {
        return noTerminal(`the window is too short for the question (it needs ${height + 1} rows)`);
      }
      const until = clock(new Date(now().getTime() + limitMs));
      const checked = items.map(() => true);
      let cursor = 0;
      let message = '';
      const show = (again: boolean) => {
        if (again) output.write(`${ESC}[${height}A\r`);
        const lines = screen(items, checked, cursor, message, until, output.columns ?? 80);
        output.write(lines.map((line) => `${ESC}[2K${line}\n`).join(''));
      };
      const end = (settle: () => void) => {
        clearTimeout(timer);
        choice = null;
        tty.setRawMode(false);
        output.write(`${ESC}[?25h`);
        settle();
      };
      const stop = () => end(() => reject(new Stop('stopped', 130)));
      choice = (chunk) => {
        const tokens = [...chunk.matchAll(KEYS)].map((found) => found[0]);
        message = '';
        for (const token of tokens) {
          const key = keyOf(token, tokens.length === 1);
          if (key === 'stop') return stop();
          if (key === 'enter') {
            if (checked.some(Boolean)) {
              return end(() => resolve(items.filter((_, at) => checked[at]).map((i) => i.value)));
            }
            message = 'tick at least one (space), then Enter';
            break;
          }
          if (key === 'up') cursor = (cursor + items.length - 1) % items.length;
          else if (key === 'down') cursor = (cursor + 1) % items.length;
          else if (key === 'space') checked[cursor] = !checked[cursor];
          else if (key === 'all') checked.fill(!checked.every(Boolean));
          else if (key !== null && Number(key) <= items.length) {
            cursor = Number(key) - 1;
            checked[cursor] = !checked[cursor];
          }
        }
        show(true);
      };
      tty.setRawMode(true);
      input.resume();
      output.write(`${ESC}[?25l`);
      show(false);
      const timer = setTimeout(
        () => end(() => reject(new Stop('no answer to the question within 5 minutes', 2))),
        limitMs,
      );
    });
  return {
    ask: (text: string) => question(text, false),
    askSecret: (text: string) => question(text, true),
    pick,
    close: () => {
      input.off('data', onData);
      input.off('end', onEnd);
      input.setRawMode?.(false);
      input.pause();
    },
  };
}
