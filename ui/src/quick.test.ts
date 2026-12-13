import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { plainPress, useQuick } from './quick';

const records = [{ id: 'a' }, { id: 'b' }];
const keyOf = ({ id }: { id: string }) => id;

describe('useQuick', () => {
  it('shows the record whose key is open, and none once it is closed', () => {
    const { result } = renderHook(() => useQuick(records, keyOf));
    expect(result.current.shown).toBeUndefined();

    act(() => result.current.open('b'));
    expect(result.current.shown).toBe(records[1]);

    act(() => result.current.close());
    expect(result.current.shown).toBeUndefined();
  });

  it('lets the key go once its record leaves the list, so it does not open again when the record comes back', () => {
    const { result, rerender } = renderHook(({ list }) => useQuick(list, keyOf), {
      initialProps: { list: records },
    });
    act(() => result.current.open('a'));
    expect(result.current.shown).toBe(records[0]);

    rerender({ list: [records[1]] });
    expect(result.current.shown).toBeUndefined();

    rerender({ list: records });
    expect(result.current.shown).toBeUndefined();
  });

  it('keeps it open while the record stays among the records read, whatever else changes', () => {
    const { result, rerender } = renderHook(({ list }) => useQuick(list, keyOf), {
      initialProps: { list: records },
    });
    act(() => result.current.open('b'));

    rerender({ list: [{ id: 'b' }, { id: 'c' }] });

    expect(result.current.shown).toEqual({ id: 'b' });
  });
});

describe('plainPress', () => {
  const press = (over: Partial<Record<string, unknown>> = {}) => {
    const event = {
      button: 0,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: vi.fn(),
      ...over,
    };
    const open = vi.fn();
    plainPress(open)(event as never);
    return { open, event };
  };

  it('opens on a plain press and keeps the browser from following the link', () => {
    const { open, event } = press();
    expect(open).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it('leaves a press with Ctrl, Cmd, Shift or Alt and a middle press to the browser', () => {
    for (const over of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      const { open, event } = press(over);
      expect(open).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
  });
});
