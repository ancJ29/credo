import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { shownDay } from '../day';
import { DICTIONARIES } from '../i18n';
import { NoteHead } from './DeliveryNote';

const words = DICTIONARIES.en.orders;
const waiting = DEMO_DELIVERIES.find((one) => one.state === 'waiting')!;
const head = (onMoveDay?: () => void) =>
  draw(
    <NoteHead
      request={waiting}
      today={DEMO_TODAY}
      badge={<span>badge</span>}
      menu={[]}
      onMoveDay={onMoveDay}
    />,
  );
const dayText = () =>
  screen.getByText(words.forDay.replace('{{day}}', shownDay(waiting.day, 'en')));

describe('the day in a delivery note’s head', () => {
  it('with no change given is the day in the badge’s row, as it was, with no pencil', () => {
    atWidth('wide');
    head();

    expect(dayText().parentElement).toBe(screen.getByText('badge').parentElement);
    expect(screen.queryByRole('button', { name: words.moveDay })).toBeNull();
  });

  it('given its change has a pencil right after it, which a press calls', async () => {
    atWidth('phone');
    const onMoveDay = vi.fn();
    head(onMoveDay);

    const pencil = screen.getByRole('button', { name: words.moveDay });
    expect(dayText().nextElementSibling).toBe(pencil);
    await userEvent.click(pencil);
    expect(onMoveDay).toHaveBeenCalledOnce();
  });
});
