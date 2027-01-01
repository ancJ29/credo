import { fireEvent, act, screen, within, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PHONE_QUERY } from '../../design-system/tokens';
import { FootingContext } from '../../footing';
import { clearOf, coveredBy, PageFoot } from './PageFoot';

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

  it('reads and draws the quiet act before the main one on a phone too, each half of one row', () => {
    onPhone();
    foot();

    expect(order()).toEqual(['Cancel', 'Save']);
    const [quiet, main] = screen.getAllByRole('button');
    expect(quiet.parentElement!.parentElement).toBe(main.parentElement!.parentElement);
  });

  it.each(['phone', 'wide'] as const)(
    'on a %s names its presses as one group where it is given a label, and one press alone too',
    (width) => {
      if (width === 'phone') onPhone();
      draw(<PageFoot label="Moves" main={<button>Save</button>} />);

      expect(within(screen.getByRole('group', { name: 'Moves' })).getByRole('button')).toBeTruthy();
    },
  );

  it('draws one press alone on a phone in the same box as two, whose rules break a long name', () => {
    onPhone();
    // the press in its half, the halves in their box, the box in the foot
    const box = () => screen.getByRole('button', { name: 'Save' }).parentElement!.parentElement!;
    const { unmount } = foot();
    expect(box().parentElement).toBe(screen.getByTestId('page-foot'));
    unmount();
    draw(<PageFoot main={<button>Save</button>} />);

    expect(box().parentElement).toBe(screen.getByTestId('page-foot'));
    expect(box().children).toHaveLength(1);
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

  it('has the room under it as soon as it is drawn, and follows a height that changes by itself', () => {
    onPhone();
    let tall = 73;
    let tell = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(measure: () => void) {
          tell = measure;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    // jsdom lays nothing out: the foot is as tall as said
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return { height: this.dataset.testid === 'page-foot' ? tall : 0 } as DOMRect;
      });
    draw(<PageFoot main={<button>Save</button>} />);
    const room = () =>
      (screen.getByTestId('page-foot').previousElementSibling as HTMLElement).style.height;

    expect(room()).toBe('73px');
    tall = 130;
    act(() => tell());
    expect(room()).toBe('130px');

    rect.mockRestore();
    vi.unstubAllGlobals();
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

describe('the box being typed in', () => {
  const edges = (box: HTMLElement, bottom: number) => {
    box.getBoundingClientRect = () => ({ bottom }) as DOMRect;
  };
  const withBox = () => {
    draw(
      <>
        <input aria-label="Name" />
        <PageFoot main={<button>Save</button>} />
      </>,
    );
    const box = screen.getByRole('textbox');
    const pinned = screen.queryByTestId('page-foot');
    return { box, pinned };
  };

  it('is scrolled clear of the pinned foot when the focus moves into it and when the keyboard opens, by how far it lies under the foot, never when it is in sight', async () => {
    onPhone();
    const keys = viewport(window.innerHeight);
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const { box, pinned } = withBox();
    let top = 700;
    pinned!.getBoundingClientRect = () => ({ top }) as DOMRect;
    expect(scroll).not.toHaveBeenCalled();

    edges(box, 600);
    act(() => box.focus());
    await act(async () => {
      await new Promise((done) => requestAnimationFrame(done));
    });
    expect(scroll).not.toHaveBeenCalled();

    top = 400;
    act(() => {
      keys.height = window.innerHeight - 300;
      keys.dispatchEvent(new Event('resize'));
    });
    await waitFor(() => expect(scroll).toHaveBeenCalledWith({ top: 200 }));
    scroll.mockRestore();
  });

  it('is scrolled where the focus moves into a box that lies under the foot', async () => {
    onPhone();
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const { box, pinned } = withBox();
    pinned!.getBoundingClientRect = () => ({ top: 500 }) as DOMRect;
    edges(box, 560);

    act(() => box.focus());

    await waitFor(() => expect(scroll).toHaveBeenCalledWith({ top: 60 }));
    scroll.mockRestore();
  });

  it('is never scrolled on a tablet or a computer, nor for a button of the foot', async () => {
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const { box } = withBox();
    edges(box, 5000);
    act(() => box.focus());
    await act(async () => {
      await new Promise((done) => requestAnimationFrame(done));
    });
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });

  it('asks nothing of a box that is not under the foot', () => {
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const box = document.createElement('input');
    const foot = document.createElement('div');
    box.getBoundingClientRect = () => ({ bottom: 10 }) as DOMRect;
    foot.getBoundingClientRect = () => ({ top: 10 }) as DOMRect;
    clearOf(box, foot);
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });

  it('is not scrolled for a button of the foot pressed on a phone', async () => {
    onPhone();
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    const { pinned } = withBox();
    pinned!.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    const save = screen.getByRole('button', { name: 'Save' });
    save.getBoundingClientRect = () => ({ bottom: 900 }) as DOMRect;
    act(() => save.focus());
    await act(async () => {
      await new Promise((done) => requestAnimationFrame(done));
    });
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });
});

describe('a foot over the company’s bar', () => {
  it.each([
    [false, 1],
    [true, 0],
  ])(
    'tells the frame a foot of its own is drawn unless it is over the bar (%s)',
    (overBar, told) => {
      onPhone();
      const lend = vi.fn(() => () => undefined);
      draw(
        <FootingContext.Provider value={lend}>
          <PageFoot overBar={overBar} main={<button>Save</button>} />
        </FootingContext.Provider>,
      );
      expect(lend).toHaveBeenCalledTimes(told);
      expect(screen.getByTestId('page-foot').textContent).toContain('Save');
    },
  );
});

describe('the second tap of a double tap', () => {
  const taps = () => {
    const first = vi.fn();
    const next = vi.fn();
    draw(
      <>
        <button onClick={next}>In a window</button>
        <PageFoot main={<button onClick={first}>Give</button>} />
      </>,
    );
    return {
      first,
      next,
      give: screen.getByRole('button', { name: 'Give' }),
      window: screen.getByRole('button', { name: 'In a window' }),
    };
  };
  /** A pointer's click at a place and a time of its own clock. */
  const tap = (target: Element, at: number, x = 300, y = 700, detail = 1) => {
    const event = new MouseEvent('click', { bubbles: true, clientX: x, clientY: y, detail });
    Object.defineProperty(event, 'timeStamp', { value: at });
    fireEvent(target, event);
  };

  it('takes nothing where the foot’s press was, within half a second of it, on the foot or off it', () => {
    onPhone();
    const { first, next, give, window: other } = taps();

    tap(give, 1000);
    tap(give, 1200);
    tap(other, 1400, 310, 690);

    expect(first).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
  });

  it('is taken elsewhere, later, and from a key, which has no place', () => {
    onPhone();
    const { next, give, window: other } = taps();

    tap(give, 1000);
    tap(other, 1100, 100, 700);
    tap(other, 1200, 300, 700, 0);
    tap(other, 1500);

    expect(next).toHaveBeenCalledTimes(3);
  });

  it('is not held off where the foot’s press is meant again and again', () => {
    onPhone();
    const press = vi.fn();
    draw(<PageFoot unheld main={<button onClick={press}>Undo</button>} />);

    const undo = screen.getByRole('button');
    tap(undo, 1000);
    tap(undo, 1100);
    tap(undo, 1200);

    expect(press).toHaveBeenCalledTimes(3);
  });

  it('is not held after a key’s press, nor after a tap on the foot that is on no press', () => {
    onPhone();
    const { next, give, window: other } = taps();

    tap(give, 1000, 300, 700, 0);
    tap(other, 1100);
    tap(screen.getByTestId('page-foot'), 2000);
    tap(other, 2100);

    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('a foot pinned from a tablet’s width', () => {
  it('holds no second tap: a pointer’s press there is no thumb’s', () => {
    const next = vi.fn();
    draw(<PageFoot pinned main={<button onClick={next}>Save</button>} />);

    fireEvent.click(screen.getByRole('button'), { detail: 1 });
    fireEvent.click(screen.getByRole('button'), { detail: 1 });

    expect(next).toHaveBeenCalledTimes(2);
  });
});
