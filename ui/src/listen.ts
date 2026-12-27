/**
 * Listening to what a person says, over the browser's own `SpeechRecognition`, so that no wait is without an end: every
 * try ends by the browser, by its error, by a limit of ours or by the person, and late news of an ended try is not read.
 * No React and no words of a screen: the recogniser and the clock are handed in, as `lookups.ts` has them.
 */

/** Nothing heard yet, the microphone not open or open: the person is asked, and it goes on listening. */
export const ASK_MS = 5000;
/** Open and still no word: the microphone is let go. */
export const GIVE_UP_MS = 12_000;
/** Never opened; the phone may be asking for the permission meanwhile. */
export const OPENING_MS = 25_000;
/** Words came, then silence: the phrase is over, whatever the browser says. */
export const QUIET_MS = 3000;
/** Told to stop: how long the browser may take to say it has. */
export const CLOSING_MS = 1500;
/** Waiting on the keyboard with nothing typed or said: how long until the person is told where its microphone is set. */
export const NO_WORDS_MS = 10_000;

/** What of a browser's `SpeechRecognition` is used, which TypeScript's own library does not type. */
export type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onresult: ((event: { results: Results }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type Results = ArrayLike<ArrayLike<{ transcript: string }>>;

/** What a listener is made of; each is a stand-in in a test. `wait` returns the way to call the wait off. */
export type ListenParts = {
  make: () => Recognizer;
  wait: (ms: number, then: () => void) => () => void;
};

export const timerWait: ListenParts['wait'] = (ms, then) => {
  const id = setTimeout(then, ms);
  return () => clearTimeout(id);
};

export const isApple = ({
  userAgent,
  platform,
  maxTouchPoints,
}: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>) =>
  /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);

type Listens = Pick<Window, 'navigator' | 'isSecureContext'> & {
  SpeechRecognition?: new () => Recognizer;
  webkitSpeechRecognition?: new () => Recognizer;
};

/** The window's recogniser, or none where the page may not listen: no recogniser, a page that is not secure, and every
 * iPhone and iPad, whose Safari hears only sometimes, so there the keyboard's own microphone is used. */
export function recognizerIn(view: Listens): (() => Recognizer) | null {
  const Speech = view.SpeechRecognition ?? view.webkitSpeechRecognition;
  return Speech && view.isSecureContext && !isApple(view.navigator) ? () => new Speech() : null;
}

export const canListen = (view: Listens = window) => recognizerIn(view) !== null;

const join = (before: string, after: string) =>
  [before.trim(), after.trim()].filter(Boolean).join(' ');

/** All the words of a try. Some Android phones give each result with the ones before it repeated: a longer one replaces
 * what it starts with. */
export function heardIn(results: Results) {
  let all = '';
  for (const result of Array.from(results)) {
    const words = result[0].transcript.trim();
    all =
      all && words.toLowerCase().startsWith(all.toLowerCase()) ? words : join(all, words);
  }
  return all;
}

/** How far a try is. */
export type Step = 'opening' | 'ready' | 'hearing' | 'stopping';

const ERRORS = [
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'network',
  'language-not-supported',
] as const;

/** Why a person is asked what to do: `permission` not open yet, `quiet` no word yet (both still trying), `opening`
 * never opened, `nothing` ended with no word, else the browser's own error. */
export type Why = (typeof ERRORS)[number] | 'permission' | 'quiet' | 'opening' | 'nothing';

export type Trying = { step: Step; ask: Why | null };

export type Told = {
  lang: string;
  /** What the box held as the try began: what is heard is put after it. */
  before: string;
  /** The most the box holds. */
  max?: number | undefined;
  change: (trying: Trying) => void;
  /** The box's words, what it held and what is heard. */
  words: (all: string) => void;
  /** The try is over. `failed` is why where no word came and the person did not end it; `fails` how many such are in a row. */
  end: (failed: Why | null, fails: number) => void;
};

export type Listening = {
  /** The microphone's press while it listens: stops where words came, else ends. */
  press: () => void;
  /** The person turned to something else: the microphone is let go, the words heard stay. */
  end: () => void;
};

/** A listener, which counts its failures in a row and holds one try at a time. */
export function listenerWith({ make, wait }: ListenParts) {
  let fails = 0;
  let running: Listening | null = null;

  return function listen({ lang, before, max, change, words, end }: Told): Listening {
    running?.end();
    const rec = make();
    const offs: (() => void)[] = [];
    let quietOff: (() => void) | undefined;
    let ready = false;
    let heard = false;
    let told = false;
    let done = false;
    let ask: Why | null = null;
    const step = (): Step =>
      told ? 'stopping' : heard ? 'hearing' : ready ? 'ready' : 'opening';
    const show = () => change({ step: step(), ask });
    const later = (ms: number, then: () => void) => {
      // every wait is called off as the try ends
      const off = wait(ms, then);
      offs.push(off);
      return off;
    };

    const finish = (why: Why | null) => {
      if (done) return;
      done = true;
      offs.forEach((off) => off());
      try {
        rec.abort();
      } catch {
        // a browser that has ended it already may refuse
      }
      if (heard) fails = 0;
      else if (why) fails += 1;
      end(heard ? null : why, fails);
    };
    const stop = () => {
      if (done || told) return;
      told = true;
      show();
      try {
        rec.stop();
      } catch {
        // ended by the wait below
      }
      later(CLOSING_MS, () => finish('nothing'));
    };
    const asked = (why: Why) => {
      if (heard) return;
      ask = why;
      show();
    };
    const opened = () => {
      if (done || ready) return;
      ready = true;
      ask = null;
      show();
      later(ASK_MS, () => asked('quiet'));
      later(GIVE_UP_MS, () => {
        if (!heard) finish('nothing');
      });
    };

    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onstart = opened;
    rec.onaudiostart = opened;
    rec.onresult = ({ results }) => {
      if (done) return;
      const said = heardIn(results);
      if (!said) return;
      ready = true;
      heard = true;
      ask = null;
      words(join(before, said).slice(0, max));
      quietOff?.();
      quietOff = later(QUIET_MS, stop);
      show();
    };
    rec.onerror = ({ error }) => finish(ERRORS.find((one) => one === error) ?? 'nothing');
    rec.onend = () => finish('nothing');

    const listening: Listening = {
      press: () => (heard ? stop() : finish(null)),
      end: () => finish(null),
    };
    running = listening;
    later(ASK_MS, () => {
      if (!ready) asked('permission');
    });
    later(OPENING_MS, () => {
      if (!ready) finish('opening');
    });
    show();
    try {
      rec.start();
    } catch {
      finish('nothing');
    }
    return listening;
  };
}

export type Listener = ReturnType<typeof listenerWith>;
