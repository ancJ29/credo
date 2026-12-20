import type { PhotoSource } from '@credo/shared';
import type { PlaceReading, Stamp } from './photoTypes';

/** The credit OpenStreetMap asks for where its words are used. */
export const OSM_CREDIT = '© OpenStreetMap';

/** What the stamp is made of: the note and the driver it is for, the phone's clock when the picture reached the page,
 * how it was made, the place read for it (none read for a file's) and its words where a lookup gave them. `say` is
 * the app's `t`, in the driver's language. */
/** The words a stamp says, by their keys in the dictionaries. */
export type StampKey =
  'stamp.head' | 'stamp.denied' | 'stamp.unavailable' | 'stamp.timeout' | 'stamp.file';

export type StampInput = {
  say: (key: StampKey, values?: Record<string, string>) => string;
  number: string;
  driver: { name: string; code: string };
  at: number;
  source: PhotoSource;
  place: PlaceReading | null;
  words: string | null;
};

const MISSING = {
  denied: 'stamp.denied',
  unavailable: 'stamp.unavailable',
  timeout: 'stamp.timeout',
} as const;

const two = (n: number) => String(n).padStart(2, '0');

/** The phone's date and time, `dd/MM/yyyy HH:mm`, in either language. */
export function stampTime(at: number) {
  const date = new Date(at);
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** The lines written on a photo: the note and the driver; the place in words, else its coordinates with how far off
 * the fix may be, else why there is none; the date and time; and the credit where the place is OpenStreetMap's words. */
export function stampLines({ say, number, driver, at, source, place, words }: StampInput): Stamp {
  const head = say('stamp.head', { number, name: driver.name, code: driver.code });
  const time = stampTime(at);
  if (source === 'file' || place === null)
    return { head, place: say('stamp.file'), time, credit: null };
  if ('missing' in place) return { head, place: say(MISSING[place.missing]), time, credit: null };
  if (words !== null) return { head, place: words, time, credit: OSM_CREDIT };
  const { lat, lng, accuracy } = place.place;
  return {
    head,
    place: `${lat.toFixed(5)}, ${lng.toFixed(5)} (±${Math.round(accuracy)} m)`,
    time,
    credit: null,
  };
}

/** A text cut into at most `lines` lines that each `fits`, at word breaks, the last cut with "…" where it does not all fit.
 * A word too long for a line is cut within it. */
export function wrapLines(text: string, fits: (line: string) => boolean, lines: number): string[] {
  const queue = text.split(/\s+/).filter((word) => word !== '');
  const out: string[] = [];
  let line = '';
  while (queue.length > 0 && out.length < lines) {
    const word = queue.shift()!;
    const tried = line === '' ? word : `${line} ${word}`;
    if (fits(tried)) {
      line = tried;
    } else if (line !== '') {
      out.push(line);
      line = '';
      queue.unshift(word);
    } else {
      // one word wider than the line: as much of it as fits, the rest after it
      let cut = Math.max(1, word.length - 1);
      while (cut > 1 && !fits(word.slice(0, cut))) cut--;
      out.push(word.slice(0, cut));
      if (cut < word.length) queue.unshift(word.slice(cut));
    }
  }
  if (line !== '' && out.length < lines) out.push(line);
  if (queue.length > 0) {
    let last = out[out.length - 1];
    while (last.length > 1 && !fits(`${last}…`)) last = last.slice(0, -1);
    out[out.length - 1] = `${last}…`;
  }
  return out;
}
