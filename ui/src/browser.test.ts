import { describe, expect, it } from 'vitest';
import { BROWSER, browserOf } from './browser';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID_PHONE =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const ANDROID_TABLET =
  'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Version/16.0 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const isComputer = (agent: Parameters<typeof browserOf>[0]) => browserOf(agent).computer;

describe('whether a browser is a computer’s', () => {
  it('is false for a phone', () => {
    expect(isComputer({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 })).toBe(false);
    expect(
      isComputer({ userAgent: ANDROID_PHONE, platform: 'Linux armv81', maxTouchPoints: 5 }),
    ).toBe(false);
  });

  it('is false for a tablet, an Android one that does not say Mobile included', () => {
    expect(isComputer({ userAgent: IPAD, platform: 'iPad', maxTouchPoints: 5 })).toBe(false);
    expect(
      isComputer({ userAgent: ANDROID_TABLET, platform: 'Linux armv81', maxTouchPoints: 5 }),
    ).toBe(false);
  });

  it('is false for an iPad that reports itself as a Mac, which a Mac with touch points is', () => {
    expect(isComputer({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(false);
  });

  it('is true for a Mac and a Windows computer, a touch screen on the latter included', () => {
    expect(isComputer({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(true);
    expect(isComputer({ userAgent: WINDOWS, platform: 'Win32', maxTouchPoints: 10 })).toBe(true);
  });
});

describe('what a header says of its browser', () => {
  const WEBKIT = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const BLINK = 'AppleWebKit/537.36 (KHTML, like Gecko)';
  const ON_IPHONE = `Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) ${WEBKIT}`;
  const ON_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15';
  const ON_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

  it.each([
    ['Safari on an iPhone', IPHONE, 'iPhone', 5, 'safari', true, true],
    [
      'Chrome on an iPhone',
      `${ON_IPHONE} CriOS/120.0 Mobile/15E148 Safari/604.1`,
      'iPhone',
      5,
      'chrome',
      true,
      true,
    ],
    [
      'Zalo on an iPhone',
      `${ON_IPHONE} Mobile/15E148 Zalo iOS/480`,
      'iPhone',
      5,
      'other',
      true,
      true,
    ],
    ['an iPad that says it is a Mac', MAC, 'MacIntel', 5, 'safari', true, true],
    ['Safari on a Mac', MAC, 'MacIntel', 0, 'safari', false, true],
    [
      'Firefox on a Mac',
      `${ON_MAC}; rv:120.0) Gecko/20100101 Firefox/120.0`,
      'MacIntel',
      0,
      'firefox',
      false,
      true,
    ],
    ['Chrome on a computer', WINDOWS, 'Win32', 0, 'chrome', false, false],
    [
      'Edge',
      `${ON_WINDOWS} ${BLINK} Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0`,
      'Win32',
      0,
      'edge',
      false,
      false,
    ],
    [
      'Samsung Internet',
      `Mozilla/5.0 (Linux; Android 13; SM-S911B) ${BLINK} SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36`,
      'Linux armv81',
      5,
      'samsung',
      false,
      false,
    ],
    ['Chrome on Android', ANDROID_PHONE, 'Linux armv81', 5, 'chrome', false, false],
  ])('%s', (_, userAgent, platform, maxTouchPoints, name, apple, asks) => {
    const said = browserOf({ userAgent, platform, maxTouchPoints });
    expect([said.name, said.apple, said.asksToPaste]).toEqual([name, apple, asks]);
  });

  it('is worked out once for the page it runs in', () => {
    expect(BROWSER).toEqual(browserOf(navigator));
  });
});
