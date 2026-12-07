import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Gallery } from './Gallery';

const RECORD = '/48b74d079/gallery/pages/the-record-page';

/** The observers the page made, so a test can say "a plate grew" without layout. */
let observers: { call: () => void; live: boolean }[] = [];
const scroll = vi.fn();
const original = window.ResizeObserver;

beforeEach(() => {
  observers = [];
  scroll.mockClear();
  Element.prototype.scrollIntoView = scroll;
  window.ResizeObserver = class {
    private readonly entry: { call: () => void; live: boolean };
    constructor(call: () => void) {
      this.entry = { call, live: true };
      observers.push(this.entry);
    }
    observe() {}
    unobserve() {}
    disconnect() {
      this.entry.live = false;
    }
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  cleanup();
  window.ResizeObserver = original;
  // The setup's own stand-in: jsdom draws no layout.
  Element.prototype.scrollIntoView = () => {};
});

/** The stage's pictures change size: every watcher still live is told. */
const grow = () =>
  act(() => {
    for (const each of observers) if (each.live) each.call();
  });

/** Scroll calls that brought the named picture into view. */
const lockedCalls = () =>
  scroll.mock.contexts.filter(
    (context) => (context as HTMLElement).dataset.picture === 'locked-on-a-phone',
  ).length;

function Jump() {
  const go = useNavigate();
  return (
    <button type="button" onClick={() => void go(`${RECORD}#a-save-that-lost`)}>
      jump
    </button>
  );
}

function open(at = `${RECORD}#locked-on-a-phone`) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Gallery test />
      <Jump />
    </MemoryRouter>,
  );
}

describe('Gallery, a link lands on its own picture', () => {
  it('brings the named picture into view again each time the stage’s pictures change size', () => {
    open();
    const first = lockedCalls();
    expect(first).toBeGreaterThan(0);
    grow();
    expect(lockedCalls()).toBeGreaterThan(first);
  });

  it.each([
    ['scrolls', 'wheel'],
    ['touches', 'touchstart'],
    ['presses a key', 'keydown'],
    ['presses the scroll bar', 'pointerdown'],
  ])('once the person %s, a growth moves nothing', (_, kind) => {
    open();
    const first = lockedCalls();
    grow();
    expect(lockedCalls()).toBeGreaterThan(first);
    fireEvent(window, new Event(kind));
    const before = scroll.mock.calls.length;
    grow();
    expect(scroll.mock.calls.length).toBe(before);
  });

  it.each([
    ['scrolls', 'wheel'],
    ['touches', 'touchStart'],
    ['presses a key', 'keyDown'],
    ['presses the pointer', 'pointerDown'],
  ] as const)('once the person %s over a framed picture, a growth moves nothing', (_, kind) => {
    const { container } = open();
    const frame = container.querySelector('iframe') as HTMLIFrameElement;
    act(() => {
      fireEvent.load(frame);
    });
    const first = lockedCalls();
    grow();
    expect(lockedCalls()).toBeGreaterThan(first);
    // A wheel starts on something drawn in the frame, never on the bare body.
    fireEvent[kind](frame.contentDocument!.body.firstElementChild!);
    const before = scroll.mock.calls.length;
    grow();
    expect(scroll.mock.calls.length).toBe(before);
  });

  it('an address that names no picture holds nothing, and a wheel over a picture moves nothing', () => {
    const { container } = open(RECORD);
    const frame = container.querySelector('iframe') as HTMLIFrameElement;
    act(() => {
      fireEvent.load(frame);
    });
    fireEvent.wheel(frame.contentDocument!.body.firstElementChild!);
    grow();
    expect(
      scroll.mock.contexts.filter(
        (context) => (context as HTMLElement).dataset.picture !== undefined,
      ),
    ).toEqual([]);
  });

  it('a new address starts it again', () => {
    const { getByRole } = open();
    fireEvent(window, new Event('wheel'));
    fireEvent.click(getByRole('button', { name: 'jump' }));
    const before = scroll.mock.calls.length;
    expect(scroll.mock.contexts.at(-1)).toHaveProperty('dataset.picture', 'a-save-that-lost');
    grow();
    expect(scroll.mock.calls.length).toBeGreaterThan(before);
  });
});
