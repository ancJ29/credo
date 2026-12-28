import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { slipOf } from '../slip';
import { SlipPaper } from './SlipPaper';

const words = DICTIONARIES.vi;
const note = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
const paper = (prices: boolean) =>
  draw(
    <SlipPaper
      shop={{ name: 'Shop', logo: null, address: undefined, phone: undefined, language: 'vi' }}
      slips={[
        slipOf(note, {
          fields: { order: [], note: [] },
          codeOf: (line) => line.code,
          language: 'vi',
          prices,
          collects: true,
        }),
      ]}
    />,
  );
const number = (value: number) => new Intl.NumberFormat('vi').format(value);

describe('the paper slip', () => {
  it('writes each line’s price and amount only for who sees prices, the money to collect and both places to sign for all', () => {
    const priced = paper(true);
    expect(screen.getByRole('columnheader', { name: words.slip.price })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: words.slip.amount })).toBeTruthy();
    expect(screen.getAllByText(number(note.lines[0].amount!))).toHaveLength(1);
    priced.unmount();

    paper(false);
    expect(screen.queryByRole('columnheader', { name: words.slip.price })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: words.slip.amount })).toBeNull();
    expect(screen.queryByText(number(note.lines[0].amount!))).toBeNull();
    expect(screen.getByText(new RegExp(`^${words.orders.collectTotal}: `))).toBeTruthy();
    expect(screen.getByText(words.slip.giver)).toBeTruthy();
    expect(screen.getByText(words.slip.receiver)).toBeTruthy();
  });
});
