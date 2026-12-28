import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useInSight } from './useInSight';

describe('the part of the screen in sight', () => {
  it('follows the viewport as the keyboard takes its room, and stops listening when gone', () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 });
    const view = { visualViewport: viewport } as unknown as Window;
    const { result, unmount } = renderHook(() => useInSight(view));
    expect(result.current).toEqual({ height: 800, top: 0 });
    act(() => {
      viewport.height = 420;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toEqual({ height: 420, top: 0 });
    act(() => {
      viewport.offsetTop = 60;
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toEqual({ height: 420, top: 60 });
    unmount();
    viewport.height = 800;
    viewport.dispatchEvent(new Event('resize'));
    expect(result.current).toEqual({ height: 420, top: 60 });
  });

  it('is none where the browser does not say', () => {
    const { result } = renderHook(() => useInSight({} as Window));
    expect(result.current).toBeNull();
  });
});
