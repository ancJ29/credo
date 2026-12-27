import { describe, expect, it } from 'vitest';
import {
  ASK_MS,
  canListen,
  CLOSING_MS,
  GIVE_UP_MS,
  heardIn,
  listenerWith,
  OPENING_MS,
  QUIET_MS,
  recognizerIn,
  timerWait,
  type Recognizer,
  type Told,
  type Trying,
  type Why,
} from './listen';

/** A recogniser that does nothing until the test says what it heard. */
class Phone implements Recognizer {
  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;
  onstart: Recognizer['onstart'] = null;
  onaudiostart: Recognizer['onaudiostart'] = null;
  onresult: Recognizer['onresult'] = null;
  onerror: Recognizer['onerror'] = null;
  onend: Recognizer['onend'] = null;
  stopped = false;
  aborted = false;
  start() {}
  stop() {
    this.stopped = true;
  }
  abort() {
    this.aborted = true;
  }
  say(...words: string[]) {
    this.onresult?.({ results: words.map((transcript) => [{ transcript }]) });
  }
}

/** A clock moved by hand, and what a listener told of each try. */
function page(make: () => Phone = () => new Phone()) {
  let now = 0;
  const waits = new Set<{ at: number; then: () => void }>();
  const phones: Phone[] = [];
  const listen = listenerWith({
    make: () => {
      const phone = make();
      phones.push(phone);
      return phone;
    },
    wait: (ms, then) => {
      const wait = { at: now + ms, then };
      waits.add(wait);
      return () => void waits.delete(wait);
    },
  });
  const seen = {
    trying: null as Trying | null,
    words: '',
    ended: null as { failed: Why | null; fails: number } | null,
  };
  const press = (before = '', max?: number) => {
    seen.ended = null;
    return listen({
      lang: 'vi-VN',
      before,
      max,
      change: (trying) => (seen.trying = trying),
      words: (all) => (seen.words = all),
      end: (failed, fails) => {
        seen.trying = null;
        seen.ended = { failed, fails };
      },
    } satisfies Told);
  };
  const go = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = [...waits].filter((one) => one.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      waits.delete(next);
      now = next.at;
      next.then();
    }
    now = end;
  };
  return { press, go, seen, phone: () => phones[phones.length - 1] };
}

describe('a try to listen', () => {
  it('that never opens asks for the permission at 5 s and is given up at 25 s', () => {
    const { press, go, seen, phone } = page();
    press();
    expect(seen.trying).toEqual({ step: 'opening', ask: null });
    go(ASK_MS - 1);
    expect(seen.trying?.ask).toBeNull();
    go(1);
    expect(seen.trying).toEqual({ step: 'opening', ask: 'permission' });
    go(OPENING_MS - ASK_MS);
    expect(seen.ended).toEqual({ failed: 'opening', fails: 1 });
    expect(phone().aborted).toBe(true);
  });

  it('that opens and hears nothing asks at 5 s, goes on listening, and lets go at 12 s', () => {
    const { press, go, seen, phone } = page();
    press();
    phone().onstart?.();
    expect(seen.trying).toEqual({ step: 'ready', ask: null });
    expect([phone().lang, phone().interimResults, phone().continuous]).toEqual([
      'vi-VN',
      true,
      false,
    ]);
    go(ASK_MS);
    expect(seen.trying).toEqual({ step: 'ready', ask: 'quiet' });
    expect(seen.ended).toBeNull();
    go(GIVE_UP_MS - ASK_MS);
    expect(seen.ended).toEqual({ failed: 'nothing', fails: 1 });
  });

  it('takes the question away as a word comes', () => {
    const { press, go, seen, phone } = page();
    press();
    phone().onaudiostart?.();
    phone().onstart?.();
    go(ASK_MS + 1000);
    phone().say('một');
    expect(seen.trying).toEqual({ step: 'hearing', ask: null });
    expect(seen.words).toBe('một');
  });

  it('closes by itself where words came and the browser never says it ended, the words kept', () => {
    const { press, go, seen, phone } = page();
    press('Cổng sau.', 20);
    phone().say('519A Lê Văn Khương');
    go(QUIET_MS);
    expect(phone().stopped).toBe(true);
    expect(seen.trying?.step).toBe('stopping');
    phone().say(' ');
    go(CLOSING_MS);
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
    expect(seen.words).toBe('Cổng sau. 519A Lê Văn Khương'.slice(0, 20));
  });

  it('neither asks nor gives up while the person goes on speaking', () => {
    const { press, go, seen, phone } = page();
    press();
    phone().onstart?.();
    for (let i = 0; i * 2000 < OPENING_MS + 2000; i += 1) {
      phone().say('dài');
      go(2000);
      expect(seen.trying).toEqual({ step: 'hearing', ask: null });
    }
    expect(phone().stopped).toBe(false);
  });

  it('reads nothing of an old try', () => {
    const { press, seen, phone } = page();
    press();
    const old = phone();
    old.onerror?.({ error: 'network' });
    expect(seen.ended).toEqual({ failed: 'network', fails: 1 });
    press();
    old.say('cũ');
    old.onend?.();
    old.onstart?.();
    expect(seen.words).toBe('');
    expect(seen.trying).toEqual({ step: 'opening', ask: null });
    expect(seen.ended).toBeNull();
  });

  it('counts the failures in a row, and starts again once something is heard', () => {
    const { press, seen, phone } = page();
    press();
    phone().onend?.();
    press();
    phone().onerror?.({ error: 'aborted' });
    expect(seen.ended).toEqual({ failed: 'nothing', fails: 2 });
    press();
    phone().say('a');
    phone().onend?.();
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
    press();
    phone().onend?.();
    expect(seen.ended).toEqual({ failed: 'nothing', fails: 1 });
  });

  it('is let go when the person takes the keyboard, which is no failure', () => {
    const { press, go, seen, phone } = page();
    const trying = press();
    phone().onstart?.();
    go(ASK_MS);
    trying.end();
    expect(phone().aborted).toBe(true);
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
    go(GIVE_UP_MS);
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
  });

  it('writes nothing over what is typed once the person has ended it', () => {
    const { press, seen, phone } = page();
    press('gõ').end();
    phone().say('nói');
    expect(seen.words).toBe('');
  });

  it('keeps the words heard where the person confirms while it listens', () => {
    const { press, seen, phone } = page();
    const trying = press();
    phone().say('hai');
    trying.end();
    expect(seen.words).toBe('hai');
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
  });

  it('ends at once where the recogniser will not start', () => {
    const { press, seen } = page(() => {
      const phone = new Phone();
      phone.start = () => {
        throw new Error('InvalidStateError');
      };
      phone.abort = () => {
        throw new Error('not started');
      };
      return phone;
    });
    press();
    expect(seen.ended).toEqual({ failed: 'nothing', fails: 1 });
  });

  it('changes nothing once closed, and its microphone’s press stops where words came, else ends', () => {
    const { press, go, seen, phone } = page();
    press().press();
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
    expect(phone().stopped).toBe(false);
    const trying = press();
    phone().stop = () => {
      throw new Error('already ended');
    };
    phone().say('x');
    trying.press();
    trying.press();
    expect(seen.trying?.step).toBe('stopping');
    go(CLOSING_MS);
    expect(seen.ended).toEqual({ failed: null, fails: 0 });
  });

  it('ends the try before it as another begins', () => {
    const { press, phone } = page();
    press();
    const first = phone();
    press();
    expect(first.aborted).toBe(true);
  });
});

describe('where the page may listen', () => {
  const view = (userAgent: string, more: object = {}) => ({
    isSecureContext: true,
    navigator: { userAgent, platform: 'Linux', maxTouchPoints: 5 } as Navigator,
    webkitSpeechRecognition: Phone,
    ...more,
  });

  it('is a secure page with a recogniser, not on an iPhone or an iPad', () => {
    expect(recognizerIn(view('Android'))?.()).toBeInstanceOf(Phone);
    expect(canListen(view('Android', { SpeechRecognition: Phone }))).toBe(true);
    expect(canListen(view('Android', { webkitSpeechRecognition: undefined }))).toBe(false);
    expect(canListen(view('Android', { isSecureContext: false }))).toBe(false);
    expect(canListen(view('iPhone'))).toBe(false);
    const iPadAsMac = { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 };
    expect(canListen(view('', { navigator: iPadAsMac }))).toBe(false);
    // the test's own window has no recogniser
    expect(canListen()).toBe(false);
  });
});

describe('the words heard', () => {
  const results = (...all: string[]) => all.map((transcript) => [{ transcript }]);

  it('are joined, a longer one replacing what it starts with', () => {
    expect(heardIn(results('gọi', 'trước'))).toBe('gọi trước');
    expect(heardIn(results('Gọi', 'gọi trước', 'gọi trước khi đến'))).toBe('gọi trước khi đến');
    expect(heardIn(results(' ', ''))).toBe('');
  });
});

describe('the clock', () => {
  it('runs a wait and calls one off', async () => {
    let ran = 0;
    timerWait(0, () => (ran += 1))();
    await new Promise<void>((done) => timerWait(1, done));
    expect(ran).toBe(0);
  });
});
