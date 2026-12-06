import { MantineProvider } from '@mantine/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePull, usePullMark } from './usePull';

function Probe({ on = true, onPull }: { on?: boolean; onPull: () => void }) {
  const offset = usePull(onPull, on);
  return <div role="status">{offset}</div>;
}

const at = (clientY: number) => ({ touches: [{ clientY }] });

function scrolledTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
}

afterEach(() => scrolledTo(0));

describe('usePull', () => {
  it('draws half the finger’s travel, at most 96, and refreshes once on release past 64 px', () => {
    const onPull = vi.fn();
    render(<Probe onPull={onPull} />);

    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(140));
    expect(screen.getByRole('status').textContent).toBe('20');
    fireEvent.touchMove(document, at(500));
    expect(screen.getByRole('status').textContent).toBe('96');
    expect(onPull).not.toHaveBeenCalled();
    fireEvent.touchEnd(document);
    expect(onPull).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toBe('0');
    // a release with no finger down is nothing
    fireEvent.touchEnd(document);
    expect(onPull).toHaveBeenCalledOnce();
  });

  it('does not refresh on a short pull, a pull up, a cancelled touch or a second finger', () => {
    const onPull = vi.fn();
    render(<Probe onPull={onPull} />);

    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(150));
    fireEvent.touchEnd(document);
    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(20));
    expect(screen.getByRole('status').textContent).toBe('0');
    fireEvent.touchEnd(document);
    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(400));
    fireEvent.touchCancel(document);
    fireEvent.touchStart(document, { touches: [{ clientY: 100 }, { clientY: 100 }] });
    fireEvent.touchMove(document, at(400));
    fireEvent.touchEnd(document);
    expect(onPull).not.toHaveBeenCalled();
  });

  it('never pulls from below the top, nor once the page has scrolled meanwhile', () => {
    const onPull = vi.fn();
    render(<Probe onPull={onPull} />);

    scrolledTo(200);
    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(400));
    fireEvent.touchEnd(document);
    scrolledTo(0);
    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(160));
    scrolledTo(30);
    fireEvent.touchMove(document, at(400));
    expect(screen.getByRole('status').textContent).toBe('0');
    fireEvent.touchEnd(document);
    expect(onPull).not.toHaveBeenCalled();
  });

  it('never pulls from a touch that starts inside a dialog, and still pulls from one outside it', () => {
    const onPull = vi.fn();
    render(
      <>
        <Probe onPull={onPull} />
        <div role="dialog">
          <button>inside</button>
        </div>
        <button>outside</button>
      </>,
    );
    const inside = screen.getByRole('button', { name: 'inside' });
    const outside = screen.getByRole('button', { name: 'outside' });

    fireEvent.touchStart(inside, at(100));
    fireEvent.touchMove(inside, at(400));
    expect(screen.getByRole('status').textContent).toBe('0');
    fireEvent.touchEnd(inside);
    expect(onPull).not.toHaveBeenCalled();
    fireEvent.touchStart(outside, at(100));
    fireEvent.touchMove(outside, at(400));
    fireEvent.touchEnd(outside);
    expect(onPull).toHaveBeenCalledOnce();
  });

  it('holds the browser’s own pull off the page’s root while it is on, and gives it back after', () => {
    document.documentElement.style.overscrollBehaviorY = 'auto';
    const view = render(<Probe onPull={vi.fn()} />);
    expect(document.documentElement.style.overscrollBehaviorY).toBe('contain');
    view.rerender(<Probe on={false} onPull={vi.fn()} />);
    expect(document.documentElement.style.overscrollBehaviorY).toBe('auto');
    fireEvent.touchStart(document, at(100));
    fireEvent.touchMove(document, at(400));
    expect(screen.getByRole('status').textContent).toBe('0');
    view.unmount();
  });

  it('calls the latest function it was given', () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<Probe onPull={first} />);
    view.rerender(<Probe onPull={second} />);

    act(() => {
      fireEvent.touchStart(document, at(0));
      fireEvent.touchMove(document, at(200));
      fireEvent.touchEnd(document);
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});

describe('usePullMark', () => {
  function Mark({ check, on = true }: { check: () => Promise<unknown>; on?: boolean }) {
    return <MantineProvider env="test">{usePullMark(check, on, 'Checking')}</MantineProvider>;
  }
  const pull = () => {
    fireEvent.touchStart(document, at(0));
    fireEvent.touchMove(document, at(200));
    fireEvent.touchEnd(document);
  };

  it('draws no mark at rest', () => {
    render(<Mark check={vi.fn()} />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a pull calls the check and the mark stays, named, until the check ends', async () => {
    let release: () => void = () => {};
    const check = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    render(<Mark check={check} />);

    act(pull);
    expect(check).toHaveBeenCalledOnce();
    expect(screen.getByRole('status', { name: 'Checking' })).toBeTruthy();
    await act(async () => {
      release();
      await Promise.resolve();
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('draws and calls nothing while it is off', () => {
    const check = vi.fn();
    render(<Mark check={check} on={false} />);

    act(pull);
    expect(check).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
