import type { DeliveryRequest } from '@credo/shared';
import { DEMO_DELIVERIES } from '@credo/shared/demo';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { memoryKeyValue } from './heldPhotos';
import type { PageProps } from './page';
import { seenChanges } from './seenChanges';
import { useOpenedNote } from './useChanged';

const { status: _status, ...note } = DEMO_DELIVERIES.find((one) => one.state === 'waiting')!;
const changed = (at: number, part: 'day' | 'goods'): DeliveryRequest => ({
  ...note,
  corrected: { at, by: 'An', what: { [part]: at } },
});

describe('the note in front of its driver', () => {
  it('marks a change that arrives while it is open against what was seen as it was opened', async () => {
    const store = seenChanges(memoryKeyValue(), { company: 'demo', person: 'tung' });
    const page = { seen: store } as PageProps;
    const view = renderHook((request: DeliveryRequest) => useOpenedNote(page, request), {
      initialProps: changed(10, 'goods'),
    });
    await waitFor(() => expect(view.result.current).toEqual({ day: false, goods: true }));

    view.rerender(changed(20, 'day'));

    await waitFor(() => expect(view.result.current).toEqual({ day: true, goods: false }));
    expect(await store.read()).toEqual({ [note.id]: 20 });
  });
});
