import { act, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMatches } from './useMatches';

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

function Probe({ query }: { query: string }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const matches = useMatches(node, query);
  return (
    <div ref={setNode} data-testid="probe">
      {String(matches)}
    </div>
  );
}

describe('useMatches', () => {
  it('is false until the element is there, then answers for the page’s window and follows its changes', () => {
    const query = answering(true);
    const pageAsk = vi.fn(() => query.list as unknown as MediaQueryList);
    window.matchMedia = pageAsk;

    const { unmount } = render(<Probe query="(min-width: 10em)" />);

    expect(pageAsk).toHaveBeenCalledWith('(min-width: 10em)');
    expect(screen.getByTestId('probe').textContent).toBe('true');
    act(() => query.change(false));
    expect(screen.getByTestId('probe').textContent).toBe('false');
    unmount();
    expect(query.listeners.size).toBe(0);
  });

  it('asks the window of a frame the element is drawn in, and the page’s when that window cannot answer', () => {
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
    const answered = render(<Probe query="r" />, { container: container() });
    expect(own).toHaveBeenCalledWith('r');
    expect(within(asked.body).getByTestId('probe').textContent).toBe('true');
    answered.unmount();
    frame.remove();
  });
});
