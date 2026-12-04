import { act, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawInFrame } from '../tests/frame';
import { usePhone } from './usePhone';
import { useWide } from './useWide';
import { useMatches, WindowRoot } from './useMatches';

const realMatchMedia = window.matchMedia.bind(window);
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

/** A media query that answers `matches` and lets a test change its answer. */
function answering(matches: boolean) {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  const list = {
    matches,
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
      listeners.delete(listener),
  };
  return {
    list,
    change: (next: boolean) => {
      list.matches = next;
      listeners.forEach((listener) => listener({ matches: next }));
    },
    listeners,
  };
}

/** Draws the answer, and records every value the part was drawn with: the first is what a person sees first. */
function Probe({ query, seen }: { query: string; seen?: boolean[] }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const matches = useMatches(node, query);
  seen?.push(matches);
  return (
    <div ref={setNode} data-testid="probe">
      {String(matches)}
    </div>
  );
}

/** A part that asks no element: a screen's `usePhone` and `useWide`. */
function Screen({ seen }: { seen: [boolean, boolean][] }) {
  seen.push([usePhone(), useWide()]);
  return <p>screen</p>;
}

describe('useMatches', () => {
  it('answers for the page’s window at the first draw, where no root is given, and follows its changes', () => {
    const query = answering(true);
    const pageAsk = vi.fn(() => query.list as unknown as MediaQueryList);
    window.matchMedia = pageAsk;
    const seen: boolean[] = [];

    const { unmount } = render(<Probe query="(min-width: 10em)" seen={seen} />);

    expect(pageAsk).toHaveBeenCalledWith('(min-width: 10em)');
    expect(seen[0]).toBe(true);
    expect(screen.getByTestId('probe').textContent).toBe('true');
    act(() => query.change(false));
    expect(screen.getByTestId('probe').textContent).toBe('false');
    unmount();
    expect(query.listeners.size).toBe(0);
  });

  it('asks the window of the root it is given at the first draw, a frame’s and not the page’s', () => {
    const onPage = answering(false);
    window.matchMedia = vi.fn(() => onPage.list as unknown as MediaQueryList);
    const seen: [boolean, boolean][] = [];

    const drawn = drawInFrame(<Screen seen={seen} />, true);

    expect(seen[0]).toEqual([true, true]);
    drawn.leave();
  });

  it('asks the window of its own element once there, a frame’s, and the page’s when that window cannot answer', () => {
    const inFrame = answering(true);
    const onPage = answering(false);
    const pageAsk = vi.fn(() => onPage.list as unknown as MediaQueryList);
    window.matchMedia = pageAsk;
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const asked = frame.contentDocument!;
    const container = () => asked.body.appendChild(asked.createElement('div'));

    // a frame whose window has no `matchMedia` (jsdom's) is asked through the page's
    const bare = render(<Probe query="q" />, { container: container() });
    expect(pageAsk).toHaveBeenCalledWith('q');
    expect(within(asked.body).getByTestId('probe').textContent).toBe('false');
    bare.unmount();

    // one that can answer is asked itself
    const own = vi.fn(() => inFrame.list);
    Object.assign(frame.contentWindow!, { matchMedia: own });
    const seen: boolean[] = [];
    const answered = render(
      <WindowRoot.Provider value={() => asked.documentElement}>
        <Probe query="r" seen={seen} />
      </WindowRoot.Provider>,
      { container: container() },
    );
    expect(own).toHaveBeenCalledWith('r');
    expect(seen[0]).toBe(true);
    expect(within(asked.body).getByTestId('probe').textContent).toBe('true');
    answered.unmount();
    frame.remove();
  });
});
