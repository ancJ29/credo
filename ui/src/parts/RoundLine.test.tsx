import type { DeliveryRequest } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import type { Stops } from '../stops';
import { RoundLine } from './RoundLine';

const words = DICTIONARIES.en.stops;
const note: DeliveryRequest = {
  ...DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY)!,
  state: 'waiting',
};
/** Another waiting note of the same driver and day: with it there is something to sort. */
const second: DeliveryRequest = { ...note, id: `${note.id}-2` };
const page = {
  user: { name: 'root', root: true, permissions: {} },
  today: () => DEMO_TODAY,
} as unknown as PageProps;

/** A driver's day, nobody having arranged it unless `order` is given, with one note that has no point. */
type Drawn = {
  status?: Stops['status'];
  notes?: DeliveryRequest[];
  drawn?: DeliveryRequest[];
  order?: { hand?: true; at: number; by: { name: string } };
  whole?: boolean;
  office?: boolean;
};
const line = ({
  status = 'ready',
  notes = [note, second],
  drawn = [note],
  order,
  whole = true,
  office = true,
}: Drawn = {}) => {
  const stops = {
    status,
    orderOf: () => order,
    noPlace: (one: DeliveryRequest) => one.id === note.id,
  } as unknown as Stops;
  return draw(
    <RoundLine
      page={page}
      stops={stops}
      driver={note.driver}
      day={DEMO_TODAY}
      notes={notes}
      drawn={drawn}
      whole={whole}
      office={office}
    />,
  );
};
const lost = words.noPlaceCountOne.replace('{{n}}', '1');

describe('the line of a driver’s day', () => {
  it('is not drawn where no note of the day still waits', () => {
    line({ notes: [{ ...note, state: 'delivered' }], drawn: [] });

    expect(screen.queryByText(words.notArranged)).toBeNull();
    expect(screen.queryByText(lost)).toBeNull();
  });

  it('says of the day neither way until the stored orders are read, and still counts the stops with no point', () => {
    line({ status: 'failed' });

    expect(screen.queryByText(words.notArranged)).toBeNull();
    expect(screen.getByRole('button', { name: lost })).toBeTruthy();
  });

  it('counts a stop with no point in words alone where the card draws no row of it', () => {
    line({ drawn: [] });

    expect(screen.getByText(lost)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says who arranged the day, by hand or not, and that nobody did to whoever may sort', () => {
    const order = { at: Date.parse(`${DEMO_TODAY}T01:00:00Z`), by: { name: 'Minh' } };
    const said = (word: string) => new RegExp(`^${word.split('{{')[0]}`);
    const first = line({ order });
    expect(screen.getByText(said(words.arrangedAt))).toBeTruthy();
    first.unmount();

    const second = line({ order: { ...order, hand: true } });
    expect(screen.getByText(said(words.byHandAt))).toBeTruthy();
    second.unmount();

    line();
    expect(screen.getByText(words.notArranged)).toBeTruthy();
  });

  it('says neither that nobody arranged it nor when, of a day with one note waiting, and still counts its stop with no point', () => {
    const order = { at: Date.parse(`${DEMO_TODAY}T01:00:00Z`), by: { name: 'Minh' } };
    const one = line({ notes: [note, { ...second, state: 'delivered' }], order });
    expect(screen.queryByText(/^Arranged at /)).toBeNull();
    expect(screen.getByRole('button', { name: lost })).toBeTruthy();
    one.unmount();

    line({ notes: [note] });
    expect(screen.queryByText(words.notArranged)).toBeNull();
  });

  it('counts no stop until every day is read', () => {
    line({ whole: false });

    expect(screen.queryByText(lost)).toBeNull();
  });

  it('draws nothing on the driver’s own card where nobody arranged the day and no stop is counted', () => {
    line({ office: false, whole: false });

    expect(screen.queryByText(words.notArranged)).toBeNull();
    expect(screen.queryByText(lost)).toBeNull();
  });
});
