import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { runSeed } from './seed';
import { openPrompt, type PickItem, type Terminal } from './seed-prompt';
import { app, fake, SECRET } from './seed-support';

/** A terminal of keys typed by the test: raw mode noted, what is written kept. */
function terminal(
  over: { rows?: number; columns?: number; tty?: boolean; dumb?: boolean; raw?: boolean } = {},
) {
  const input = Object.assign(new EventEmitter(), {
    raw: [] as boolean[],
    isTTY: over.tty ?? true,
    paused: false,
    setRawMode(mode: boolean) {
      this.raw.push(mode);
    },
    resume() {
      this.paused = false;
    },
    pause() {
      this.paused = true;
    },
  });
  if (over.raw === false) delete (input as { setRawMode?: unknown }).setRawMode;
  const written: string[] = [];
  const output = {
    write: (text: string) => written.push(text),
    isTTY: over.tty ?? true,
    rows: over.rows ?? 24,
    // 0 stands for a terminal that does not say how wide it is
    columns: over.columns === 0 ? undefined : (over.columns ?? 80),
  };
  const prompt = openPrompt({ input, output, dumb: over.dumb } as unknown as Terminal);
  const type = (text: string) => input.emit('data', Buffer.from(text));
  return { input, written, prompt, type, shown: () => written.join('') };
}

describe('the prompt', () => {
  it('asks the three questions in one session, echoing the open ones and never the secret', async () => {
    const t = terminal();
    const first = t.prompt.ask('Address?');
    t.type('https://x');
    t.type('\r');
    expect(await first).toBe('https://x');
    const second = t.prompt.ask('Code?');
    t.type('acme\n');
    expect(await second).toBe('acme');
    const third = t.prompt.askSecret('Password?');
    t.type(SECRET);
    t.type('\r');
    expect(await third).toBe(SECRET);
    expect(t.shown()).toContain('Address? https://x');
    expect(t.shown()).toContain('Code? acme');
    expect(t.shown()).toContain('Password? ');
    expect(t.shown()).not.toContain(SECRET.slice(0, 4));
    expect(t.input.raw).toEqual([true, false, true, false, true, false]);
    t.prompt.close();
    expect(t.input.paused).toBe(true);
    expect(t.input.raw.at(-1)).toBe(false);
  });

  it('shows no later line of a pasted block, and a key before a question is ignored', async () => {
    const t = terminal();
    t.type('early');
    const first = t.prompt.ask('One?');
    t.type('a\nSECONDLINE\nTHIRDLINE');
    expect(await first).toBe('a');
    const second = t.prompt.askSecret('Two?');
    t.type('pw1\rHIDDENPW2\r');
    expect(await second).toBe('pw1');
    expect(t.shown()).not.toContain('SECONDLINE');
    expect(t.shown()).not.toContain('THIRDLINE');
    expect(t.shown()).not.toContain('HIDDENPW2');
    expect(t.shown()).not.toContain('early');
  });

  it('Backspace takes back what was typed and never the question', async () => {
    const t = terminal();
    const answer = t.prompt.ask('Q?');
    t.type('\x7f\b');
    expect(t.shown()).not.toContain('\b \b');
    t.type('abé\x7f');
    t.type('\x1b[A\x1b[3~\x01c\r');
    expect(await answer).toBe('abc');
    expect(t.shown().split('\b \b')).toHaveLength(2);
    const secret = t.prompt.askSecret('S?');
    t.type('xy\x7f\r');
    expect(await secret).toBe('x');
    expect(t.shown().split('\b \b')).toHaveLength(2);
  });

  it('Ctrl-C and Ctrl-D end the question as stopped, and so does the end of the input', async () => {
    for (const key of ['\x03', '\x04']) {
      const t = terminal();
      const answer = t.prompt.askSecret('S?');
      t.type(`ab${key}`);
      await expect(answer).rejects.toMatchObject({ message: 'stopped', status: 130 });
      expect(t.input.raw).toEqual([true, false]);
    }
    const t = terminal();
    const open = t.prompt.ask('Q?');
    t.input.emit('end');
    await expect(open).rejects.toMatchObject({ status: 130 });
    await expect(t.prompt.ask('Again?')).rejects.toMatchObject({ status: 130 });
    const idle = terminal();
    idle.input.emit('end');
  });

  it('works on an input that has no raw mode', async () => {
    const input = Object.assign(new EventEmitter(), {
      resume: () => undefined,
      pause: () => undefined,
    });
    const prompt = openPrompt({ input, output: { write: () => undefined } } as unknown as Terminal);
    const answer = prompt.ask('Q?');
    input.emit('data', 'typed\n');
    expect(await answer).toBe('typed');
    prompt.close();
  });
});

const ITEMS: PickItem[] = [
  { value: 'staff', words: 'staff: the first line' },
  { value: 'customers', words: 'customers: the second line' },
];
const ESC = String.fromCharCode(27);

/** The checkbox question: the keys typed one chunk each, and what it answers. */
function choose(chunks: string[], over: Parameters<typeof terminal>[0] = {}) {
  const t = terminal(over);
  const answer = t.prompt.pick(ITEMS, { now: () => new Date(2026, 11, 13, 9, 0, 0) });
  for (const chunk of chunks) t.type(chunk);
  return { t, answer };
}

describe('the checkbox question', () => {
  it('draws one screen with every line ticked, and Enter gives them all in order', async () => {
    const { t, answer } = choose(['\r']);
    expect(await answer).toEqual(['staff', 'customers']);
    expect(t.written[0]).toBe(`${ESC}[?25l`);
    expect(t.written[1].split('\n').map((line) => line.replace(`${ESC}[2K`, ''))).toEqual([
      'What to add? Waits until 09:05:00, then stops.',
      'Areas',
      '> [x] 1 staff: the first line',
      '  [x] 2 customers: the second line',
      'arrows move · space tick · 1-2 a line · a all/none · Enter · q stop',
      '',
      '',
    ]);
    expect(t.input.raw).toEqual([true, false]);
    expect(t.shown().endsWith(`${ESC}[?25h`)).toBe(true);
  });

  it('moves with the arrows, j and k, wrapping round, and space ticks the line it is on', async () => {
    for (const [keys, left] of [
      [' ', ['customers']],
      [`${ESC}[B `, ['staff']],
      [`${ESC}[C `, ['staff']],
      ['j ', ['staff']],
      ['k ', ['staff']],
      [`${ESC}[A `, ['staff']],
      [`${ESC}[D `, ['staff']],
      ['jj ', ['customers']],
      [' j ', []],
    ] as const) {
      const { t, answer } = choose([keys]);
      if (left.length === 0) {
        t.type('\r');
        expect(t.shown()).toContain('tick at least one (space), then Enter');
        t.type('k ');
        t.type('\r');
        expect(await answer).toEqual(['staff']);
      } else {
        t.type('\r');
        expect(await answer).toEqual(left);
      }
    }
  });

  it('a number ticks that line and moves to it; a number beyond the lines and other keys do nothing', async () => {
    for (const [keys, left] of [
      ['2', ['staff']],
      ['1', ['customers']],
      ['3x0', ['staff', 'customers']],
      [`${ESC}[3~${ESC}x`, ['staff', 'customers']],
      ['', ['staff', 'customers']],
    ] as const) {
      const { t, answer } = choose([keys, '\r']);
      expect(await answer).toEqual(left);
      expect(t.input.raw).toEqual([true, false]);
    }
  });

  it('a ticks all or none, and Enter with nothing ticked stays and says so', async () => {
    const { t, answer } = choose(['a', '\r']);
    expect(t.shown()).toContain('tick at least one (space), then Enter');
    t.type('2');
    t.type('\r');
    expect(await answer).toEqual(['customers']);
    const partly = choose([' a\r']);
    expect(await partly.answer).toEqual(['staff', 'customers']);
  });

  it('draws again over its own lines after a key, and drops what came after Enter', async () => {
    const { t, answer } = choose([' ', '\rjunk']);
    expect(await answer).toEqual(['customers']);
    expect(t.written[2]).toBe(`${ESC}[6A\r`);
    expect(t.written[3]).toContain('> [ ] 1 staff: the first line');
  });

  it('q, Esc alone, Ctrl-C and Ctrl-D stop it as stopped, the terminal put back', async () => {
    for (const key of ['q', ESC, '\x03', '\x04', 'x\rq']) {
      const { t, answer } = choose([key]);
      if (key === 'x\rq') {
        expect(await answer).toEqual(['staff', 'customers']);
        continue;
      }
      await expect(answer).rejects.toMatchObject({ message: 'stopped', status: 130 });
      expect(t.input.raw).toEqual([true, false]);
      expect(t.shown().endsWith(`${ESC}[?25h`)).toBe(true);
    }
  });

  it('the end of the input stops it, before and during', async () => {
    const t = terminal();
    const during = t.prompt.pick(ITEMS);
    t.input.emit('end');
    await expect(during).rejects.toMatchObject({ status: 130 });
    expect(t.input.raw).toEqual([true, false]);
    await expect(t.prompt.pick(ITEMS)).rejects.toMatchObject({ status: 130 });
  });

  it('no answer within five minutes is exit 2, by a fake clock, the terminal put back', async () => {
    vi.useFakeTimers();
    try {
      const t = terminal();
      const answer = t.prompt.pick(ITEMS);
      const caught = expect(answer).rejects.toMatchObject({
        message: 'no answer to the question within 5 minutes',
        status: 2,
      });
      vi.advanceTimersByTime(5 * 60_000 - 1);
      expect(t.input.raw).toEqual([true]);
      vi.advanceTimersByTime(1);
      await caught;
      expect(t.input.raw).toEqual([true, false]);
      expect(t.shown().endsWith(`${ESC}[?25h`)).toBe(true);
      // an answered question leaves no timer behind
      const quick = terminal();
      const done = quick.prompt.pick(ITEMS);
      quick.type('\r');
      await done;
      vi.advanceTimersByTime(10 * 60_000);
      expect(quick.input.raw).toEqual([true, false]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('with no terminal to draw in it is exit 2 and names --areas, touching nothing', async () => {
    for (const over of [{ tty: false }, { dumb: true }, { raw: false }]) {
      const t = terminal(over);
      await expect(t.prompt.pick(ITEMS)).rejects.toMatchObject({
        message:
          'no terminal to draw the question in; give the areas: pnpm seed --areas staff,customers',
        status: 2,
      });
      expect(t.written).toEqual([]);
    }
    // the whole command: the hint names the kind and --check where the run holds them
    const named = terminal({ tty: false });
    await expect(
      named.prompt.pick(ITEMS, { command: 'pnpm seed --kind cloth --check' }),
    ).rejects.toMatchObject({
      message:
        'no terminal to draw the question in; give the areas: pnpm seed --kind cloth --check --areas staff,customers',
    });
    const short = terminal({ rows: 6 });
    await expect(short.prompt.pick(ITEMS)).rejects.toMatchObject({ status: 2 });
    expect(short.written).toEqual([]);
    const enough = terminal({ rows: 7 });
    const answer = enough.prompt.pick(ITEMS);
    enough.type('\r');
    expect(await answer).toHaveLength(2);
  });

  it('draws at 80 columns where the terminal does not say its width', async () => {
    const { t, answer } = choose(['\r'], { columns: 0 });
    await answer;
    expect(t.written[1]).toContain(
      'arrows move · space tick · 1-2 a line · a all/none · Enter · q stop',
    );
  });

  it('cuts each line so that it never wraps', async () => {
    const { t, answer } = choose(['\r'], { columns: 20 });
    await answer;
    const lines = t.written[1].split('\n').map((line) => line.replace(`${ESC}[2K`, ''));
    expect(lines[0]).toBe('What to add? Waits…');
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(19);
  });
});

describe('a stop at a prompt of the command', () => {
  it('is one line, "stopped", and exit 130, with no call made', async () => {
    const t = terminal();
    const state = app();
    const out: string[] = [];
    const err: string[] = [];
    const running = runSeed(['--kind', 'demo', '--areas', 'staff'], {
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ask: t.prompt.ask,
      askSecret: t.prompt.askSecret,
      pick: t.prompt.pick,
      fetch: fake(state),
    });
    t.type('\x03');
    expect(await running).toBe(130);
    expect(err).toEqual(['stopped']);
    expect(out).toEqual([]);
    expect(state.calls).toEqual([]);
  });

  it('is the same at the checkbox question, before anything is asked', async () => {
    const t = terminal();
    const state = app();
    const err: string[] = [];
    const running = runSeed(['--kind', 'demo'], {
      out: () => undefined,
      err: (l) => err.push(l),
      ask: t.prompt.ask,
      askSecret: t.prompt.askSecret,
      pick: t.prompt.pick,
      fetch: fake(state),
    });
    t.type('q');
    expect(await running).toBe(130);
    expect(err).toEqual(['stopped']);
    expect(t.shown()).not.toContain('The app address');
    expect(state.calls).toEqual([]);
  });
});
