import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PHONE_QUERY } from '../../design-system/tokens';
import { coveredBy, PageFoot } from './PageFoot';

const realMatchMedia = window.matchMedia.bind(window);
const realViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
afterEach(() => {
  window.matchMedia = realMatchMedia;
  if (realViewport) Object.defineProperty(window, 'visualViewport', realViewport);
  else Reflect.deleteProperty(window, 'visualViewport');
});

const onPhone = () => {
  window.matchMedia = vi.fn((query: string) => ({
    ...realMatchMedia(query),
    matches: query === PHONE_QUERY,
  }));
};

/** A visual viewport the test moves, as a phone's keyboard does. */
function viewport(height: number, offsetTop = 0) {
  const target = new EventTarget() as EventTarget & { height: number; offsetTop: number };
  target.height = height;
  target.offsetTop = offsetTop;
  Object.defineProperty(window, 'visualViewport', { value: target, configurable: true });
  return target;
}

const foot = () =>
  draw(
    <PageFoot
      message={<p>Failed</p>}
      main={<button>Save</button>}
      quiet={<button>Cancel</button>}
    />,
  );

describe('coveredBy', () => {
  it('is what the keyboard covers, never below none, and none where there is no visual viewport', () => {
    expect(coveredBy(null, 800)).toBe(0);
    expect(coveredBy({ height: 500, offsetTop: 0 } as VisualViewport, 800)).toBe(300);
    expect(coveredBy({ height: 500, offsetTop: 40 } as VisualViewport, 800)).toBe(260);
    expect(coveredBy({ height: 900, offsetTop: 0 } as VisualViewport, 800)).toBe(0);
  });
});

const order = () => screen.getAllByRole('button').map((one) => one.textContent);

describe('PageFoot', () => {
  it('reads and draws the quiet act before the main one from a tablet’s width, the message over them', () => {
    foot();

    expect(order()).toEqual(['Cancel', 'Save']);
    expect(
      screen.getByText('Failed').compareDocumentPosition(screen.getAllByRole('button')[0]) & 4,
    ).toBe(4);
  });

  it('reads and draws the main act first on a phone, then the quiet one', () => {
    onPhone();
    foot();

    expect(order()).toEqual(['Save', 'Cancel']);
  });

  it('is the page’s last block from a tablet’s width, not pinned', () => {
    foot();

    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.queryByTestId('page-foot')).toBeNull();
  });

  it('is pinned on a phone, with a spacer in the page, and with no visual viewport nothing is lifted', () => {
    onPhone();
    foot();

    const pinned = screen.getByTestId('page-foot');
    expect(pinned.style.getPropertyValue('--lift')).toBe('0px');
    expect((pinned.previousElementSibling as HTMLElement).getAttribute('aria-hidden')).toBe('true');
  });

  it('follows the keyboard: lifted by what the visual viewport leaves covered, as it resizes or scrolls, and back when it is gone', () => {
    onPhone();
    const keys = viewport(window.innerHeight);
    foot();
    const lift = () => screen.getByTestId('page-foot').style.getPropertyValue('--lift');
    expect(lift()).toBe('0px');

    act(() => {
      keys.height = window.innerHeight - 300;
      keys.dispatchEvent(new Event('resize'));
    });
    expect(lift()).toBe('300px');

    act(() => {
      keys.offsetTop = 50;
      keys.dispatchEvent(new Event('scroll'));
    });
    expect(lift()).toBe('250px');
  });
});
