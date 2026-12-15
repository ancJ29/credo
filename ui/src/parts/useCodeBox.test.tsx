import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCodeBox } from './useCodeBox';

const drawnWith = (first: string) =>
  renderHook(
    ({ code }) =>
      useCodeBox({
        first: code,
        kind: 'customers',
        tried: false,
        taken: false,
        holderOf: () => null,
      }),
    { initialProps: { code: first } },
  );

describe('the code box compares with the code the form was drawn with', () => {
  it('a code typed and saved, its answer lost, then the record drawn again with it: the box still differs and sends it', () => {
    const box = drawnWith('KH-001');
    act(() => box.result.current.setCode('kh-888'));

    box.rerender({ code: 'KH-888' });

    expect(box.result.current.differs).toBe(true);
    expect(box.result.current.normal).toBe('KH-888');
  });

  it('nothing typed, the record drawn again with a colleague’s new code: the box keeps the code it was drawn with and differs from nothing; the conflict on save tells the rest', () => {
    const box = drawnWith('KH-001');

    box.rerender({ code: 'KH-777' });

    expect(box.result.current.differs).toBe(false);
    expect(box.result.current.normal).toBe('KH-001');
  });
});
