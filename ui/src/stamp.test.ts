import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './i18n';
import { OSM_CREDIT, stampLines, stampTime, wrapLines, type StampInput } from './stamp';

const WORDS = DICTIONARIES.vi.stamp;
const say: StampInput['say'] = (key, values = {}) =>
  WORDS[key.slice('stamp.'.length) as keyof typeof WORDS].replace(
    /\{\{(\w+)\}\}/g,
    (_all, name: string) => values[name],
  );
const AT = new Date(2026, 11, 20, 9, 5).getTime();
const base: StampInput = {
  say,
  number: 'GH-012',
  driver: { name: 'Nguyễn Văn An', code: 'NV-005' },
  at: AT,
  source: 'camera',
  place: { place: { lat: 10.7769, lng: 106.7009, accuracy: 19.6, at: 1 } },
  words: null,
};

describe('the stamp', () => {
  it('names the note and the driver, and the phone’s date and time as dd/MM/yyyy HH:mm', () => {
    expect(stampTime(AT)).toBe('20/12/2026 09:05');
    const stamp = stampLines({ ...base, words: '12 Nguyễn Huệ, Bến Nghé' });
    expect(stamp.head).toBe('Phiếu giao hàng GH-012 · Nguyễn Văn An (NV-005)');
    expect(stamp.time).toBe('20/12/2026 09:05');
  });

  it('writes the place in words with the credit of OpenStreetMap', () => {
    expect(stampLines({ ...base, words: '12 Nguyễn Huệ' })).toMatchObject({
      place: '12 Nguyễn Huệ',
      credit: OSM_CREDIT,
    });
    expect(OSM_CREDIT).toBe('© OpenStreetMap');
  });

  it('writes the coordinates and how far off they may be where there are no words, with no credit', () => {
    expect(stampLines(base)).toMatchObject({
      place: '10.77690, 106.70090 (±20 m)',
      credit: null,
    });
  });

  it('says why there is no place, and that a file’s place is never read', () => {
    for (const [missing, words] of [
      ['denied', 'Không có vị trí: không được phép'],
      ['unavailable', 'Không có vị trí: điện thoại không xác định được'],
      ['timeout', 'Không có vị trí: không xác định kịp'],
    ] as const)
      expect(stampLines({ ...base, place: { missing } })).toMatchObject({
        place: words,
        credit: null,
      });
    const file = { place: 'Không có vị trí: ảnh chọn từ tệp', credit: null };
    expect(stampLines({ ...base, source: 'file', place: null })).toMatchObject(file);
    expect(stampLines({ ...base, source: 'file' })).toMatchObject(file);
    expect(stampLines({ ...base, place: null })).toMatchObject(file);
  });
});

describe('the wrapping of a line', () => {
  const fits = (limit: number) => (line: string) => line.length <= limit;

  it('breaks at words, into at most the lines given', () => {
    expect(wrapLines('một hai ba bốn', fits(9), 2)).toEqual(['một hai', 'ba bốn']);
    expect(wrapLines('một', fits(9), 2)).toEqual(['một']);
    expect(wrapLines('', fits(9), 2)).toEqual([]);
  });

  it('cuts the last line with an ellipsis where the rest does not fit', () => {
    expect(wrapLines('aaaa bbbb cccc dddd', fits(9), 2)).toEqual(['aaaa bbbb', 'cccc dddd']);
    expect(wrapLines('aaaa bbbb cccc dddd eeee', fits(9), 2)).toEqual(['aaaa bbbb', 'cccc ddd…']);
  });

  it('cuts a word wider than the line within it', () => {
    expect(wrapLines('abcdefghijkl', fits(5), 3)).toEqual(['abcde', 'fghij', 'kl']);
    expect(wrapLines('abcdefghijklmnopqrst', fits(5), 2)).toEqual(['abcde', 'fghi…']);
    expect(wrapLines('xy', () => false, 3)).toEqual(['x', 'y']);
  });
});
