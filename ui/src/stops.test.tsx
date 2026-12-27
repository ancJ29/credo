import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PageProps } from './page';
import { useStops } from './stops';

describe('useStops', () => {
  it('is null for a company that set no shop’s place, so each list runs as it did', () => {
    const page = { today: () => '2026-12-27' } as unknown as PageProps;

    const { result } = renderHook(() => useStops(page, [], true));

    expect(result.current).toBeNull();
  });
});
