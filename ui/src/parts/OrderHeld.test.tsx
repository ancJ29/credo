import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addDays, NOTE_MAX, SEND_AHEAD_DAYS, SEND_BEHIND_DAYS, sendableOn } from '@credo/shared';
import { DEMO_TODAY } from '@credo/shared/demo';
import type { PageProps } from '../page';
import { draw as drawScreen } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { makeQueryClient } from '../queries';
import { SendForm, useSendBoxes, useSendChoice } from './OrderSend';

const user = userEvent.setup({ delay: null });

type Driver = { id: string; code: string; name: string };
const held = vi.hoisted(() => ({ drivers: [] as Driver[] }));
vi.mock('../sees', async (original) => ({
  ...(await original<typeof import('../sees')>()),
  useDrivers: () => ({ status: 'ready', reload: () => {}, drivers: held.drivers }),
}));

/** The boxes read the customers' copy, so a hook is drawn under a query client of its own. */
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={makeQueryClient()}>{children}</QueryClientProvider>
);

const ann: Driver = { id: 'a', code: 'EMP-0001', name: 'An' };
const binh: Driver = { id: 'b', code: 'EMP-0002', name: 'Bình' };
const page = {
  today: () => DEMO_TODAY,
  user: { root: true, permissions: {} },
} as unknown as PageProps;

/** The two hooks as a card or a dialog calls them, over the drivers `held` names at each draw. */
const draw = (drivers: Driver[]) => {
  held.drivers = drivers;
  return renderHook(
    () => {
      const choice = useSendChoice(page, DEMO_TODAY);
      return { choice, boxes: useSendBoxes(page, DEMO_TODAY, false, choice) };
    },
    { wrapper },
  );
};
const now = (drivers: Driver[], view: ReturnType<typeof draw>) => {
  held.drivers = drivers;
  view.rerender();
  return view.result.current.boxes;
};

describe('who delivers, held where only one person can', () => {
  it('holds the one person who can, for the box and for the press', () => {
    const boxes = draw([ann]).result.current.boxes;

    expect(boxes.driverId).toBe('a');
    expect(boxes.held).toBe(true);
    expect(boxes.ready).toBe(true);
  });

  it('pages 9: the press is ready where the server’s own judge, `sendableOn`, says the day may be sent: both edges ready, a day outside each not', () => {
    held.drivers = [ann];
    const orderDay = addDays(DEMO_TODAY, -3);
    const readyOn = (day: string) =>
      renderHook(
        () => {
          const choice = useSendChoice(page, orderDay);
          return useSendBoxes(page, orderDay, false, { ...choice, day });
        },
        { wrapper },
      ).result.current.ready;
    const edges = [
      addDays(orderDay, -1),
      orderDay,
      addDays(DEMO_TODAY, SEND_AHEAD_DAYS),
      addDays(DEMO_TODAY, SEND_AHEAD_DAYS + 1),
    ];

    expect(edges.map(readyOn)).toEqual([false, true, true, false]);
    expect(edges.map(readyOn)).toEqual(edges.map((day) => sendableOn(orderDay, DEMO_TODAY, day)));
  });

  it('holds nobody where two can, and nobody where none can', () => {
    const two = draw([ann, binh]).result.current.boxes;
    const none = draw([]).result.current.boxes;

    expect([two.driverId, two.held, two.ready]).toEqual(['', false, false]);
    expect([none.driverId, none.held, none.ready]).toEqual(['', false, false]);
  });

  it('lets the held name go for good once it is typed over or emptied by hand, and does not put it back', () => {
    const view = draw([ann]);

    act(() => view.result.current.choice.onDriver(''));
    const boxes = now([ann], view);

    expect([boxes.driverId, boxes.held, boxes.ready]).toEqual(['', false, false]);
    expect(now([ann], view).driverId).toBe('');
  });

  it('holds nobody any more when a second person who can deliver arrives while the box is untouched', () => {
    const view = draw([ann]);
    expect(view.result.current.boxes.driverId).toBe('a');

    const boxes = now([ann, binh], view);

    expect([boxes.driverId, boxes.held, boxes.ready]).toEqual(['', false, false]);
  });

  it('empties the box where the person chosen can no longer deliver, and does not hold the one left in her place', () => {
    const view = draw([ann, binh]);
    act(() => view.result.current.choice.onDriver('b'));
    expect(view.result.current.boxes.driverId).toBe('b');
    expect(view.result.current.boxes.held).toBe(false);

    const boxes = now([ann], view);

    expect([boxes.driverId, boxes.held, boxes.ready]).toEqual(['', false, false]);
  });

  it('keeps a choice made among the people who can, and holds the one again after a reset', () => {
    const view = draw([ann]);
    act(() => view.result.current.choice.onDriver('a'));
    expect(view.result.current.boxes.held).toBe(false);
    expect(view.result.current.boxes.driverId).toBe('a');

    act(() => view.result.current.choice.reset());

    expect(view.result.current.boxes.held).toBe(true);
    expect(view.result.current.boxes.driverId).toBe('a');
  });
});

describe('the driver box, typed in', () => {
  function Card() {
    const choice = useSendChoice(page, DEMO_TODAY);
    const boxes = useSendBoxes(page, DEMO_TODAY, false, choice);
    return <SendForm {...boxes} />;
  }

  it('counts as a touch: with two people who can deliver, what is typed is not replaced by the one left when the other cannot deliver any more', async () => {
    held.drivers = [ann, binh];
    const view = drawScreen(<Card />, 'vi');
    const box = screen.getByRole<HTMLInputElement>('combobox', {
      name: DICTIONARIES.vi.orders.driver,
    });

    await user.type(box, 'Bì');
    held.drivers = [ann];
    view.rerender(<Card />);

    expect(box.value).toBe('Bì');
  });
});

describe('the day a step that sends starts on', () => {
  const dayOn = (minDay: string, planned?: string) =>
    renderHook(() => useSendChoice(page, minDay, planned), { wrapper }).result.current.day;
  const least = addDays(DEMO_TODAY, -SEND_BEHIND_DAYS);

  it('is the order’s planned day where the window opens on it, whether the order’s day is inside the window or long past', () => {
    expect(dayOn(DEMO_TODAY, addDays(DEMO_TODAY, 1))).toBe(addDays(DEMO_TODAY, 1));
    expect(dayOn(addDays(DEMO_TODAY, -100), least)).toBe(least);
  });

  it('is today where the planned day lies before the window or after it, and the order’s own day where that is later than today', () => {
    expect(dayOn(addDays(DEMO_TODAY, -100), addDays(least, -1))).toBe(DEMO_TODAY);
    expect(dayOn(DEMO_TODAY, addDays(DEMO_TODAY, SEND_AHEAD_DAYS + 1))).toBe(DEMO_TODAY);
    expect(dayOn(addDays(DEMO_TODAY, 2))).toBe(addDays(DEMO_TODAY, 2));
  });
});

describe('the focus after the window that adds a person closes', () => {
  it('stays where it was where someone is chosen and no press can take it', () => {
    held.drivers = [ann];
    const card = (open: boolean) => (
      <SendForm
        drivers={[ann]}
        driverId="a"
        day={DEMO_TODAY}
        minDay={DEMO_TODAY}
        maxDay={addDays(DEMO_TODAY, SEND_AHEAD_DAYS)}
        add={{ onAdd: vi.fn(), open }}
        onDriver={vi.fn()}
        onDay={vi.fn()}
      />
    );
    const view = drawScreen(card(true), 'vi');
    vi.useFakeTimers();

    view.rerender(card(false));
    act(() => void vi.advanceTimersByTime(120));
    vi.useRealTimers();

    expect(document.activeElement).toBe(document.body);
  });
});

describe('the memo for the driver in the send’s form', () => {
  it('ends the form where a change is taken, is kept with the other choices, is said trimmed, none for spaces, and goes at a reset', async () => {
    held.drivers = [ann];
    const view = draw([ann]);
    expect(view.result.current.boxes.memo).toBeUndefined();
    act(() => view.result.current.choice.onDriverNote('  Đi cổng sau '));
    expect(now([ann], view).driverNote).toBe('  Đi cổng sau ');
    expect(now([ann], view).memo).toBe('Đi cổng sau');
    act(() => view.result.current.choice.onDriverNote('   '));
    expect(view.result.current.boxes.memo).toBeUndefined();
    act(() => view.result.current.choice.onDriverNote('Gọi trước'));
    act(() => view.result.current.choice.reset());
    expect(view.result.current.boxes.driverNote).toBe('');

    const onDriverNote = vi.fn();
    drawScreen(
      <SendForm
        drivers={[ann]}
        driverId="a"
        day={DEMO_TODAY}
        minDay={DEMO_TODAY}
        maxDay={addDays(DEMO_TODAY, SEND_AHEAD_DAYS)}
        driverNote="Gọi"
        onDriverNote={onDriverNote}
        onDriver={vi.fn()}
        onDay={vi.fn()}
      />,
      'vi',
    );
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: DICTIONARIES.vi.orders.driverNote,
    });
    expect(box.value).toBe('Gọi');
    expect(box.maxLength).toBe(NOTE_MAX);
    await user.type(box, '!');
    expect(onDriverNote).toHaveBeenLastCalledWith('Gọi!');
  });
});
