import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { shownDay } from '../day';
import { DICTIONARIES } from '../i18n';
import { CallAndMap } from './CallAndMap';
import { NoteHead, NoteInfo, NoteLines, StatusBox } from './DeliveryNote';

const words = DICTIONARIES.en.orders;
const waiting = DEMO_DELIVERIES.find((one) => one.state === 'waiting')!;
const day = shownDay(waiting.day, 'en');

describe('a delivery note’s head', () => {
  it('says no day of its own, and the driver’s words for it where they are given', () => {
    const head = (dayWords?: string) =>
      draw(
        <NoteHead
          request={waiting}
          today={DEMO_TODAY}
          badge={<span>badge</span>}
          menu={[]}
          {...(dayWords === undefined ? {} : { dayWords })}
        />,
      );
    const office = head();
    expect(screen.queryByText(day, { exact: false })).toBeNull();
    office.unmount();

    head('Today');
    expect(screen.getByText('Today').parentElement).toBe(screen.getByText('badge').parentElement);
  });
});

describe('the one act of a delivery note’s head', () => {
  it('waits while its menu row would', () => {
    draw(
      <NoteHead
        request={waiting}
        today={DEMO_TODAY}
        badge={<span>badge</span>}
        menu={[{ label: 'Act', icon: <span />, onClick: () => undefined, disabled: true }]}
        loneAct
      />,
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Act' }).disabled).toBe(true);
  });
});

describe('the notes in a delivery note’s information', () => {
  it('are the customer’s card and then the page’s memo, and no note of the order', () => {
    draw(
      <NoteInfo
        day={waiting.day}
        driver={{ name: waiting.driver.name }}
        customer={<span>card</span>}
        driverNote={<span>memo</span>}
        total={undefined}
        collects
      />,
    );

    expect(screen.getByText('card').nextElementSibling).toBe(screen.getByText('memo'));
    expect(screen.queryByText(words.note)).toBeNull();
  });
});

describe('the day in a delivery note’s information', () => {
  const info = (onMoveDay?: () => void) =>
    draw(
      <NoteInfo
        day={waiting.day}
        onMoveDay={onMoveDay}
        driver={{ name: waiting.driver.name }}
        customer={<span>card</span>}
        total={undefined}
        collects
      />,
    );

  it('with no change given is the day with no pencil', () => {
    atWidth('wide');
    info();

    expect(screen.getByText(day)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.moveDay })).toBeNull();
    expect(screen.queryByText(words.collectTotal)).toBeNull();
  });

  it('given its change has a pencil right beside it, which a press calls', async () => {
    atWidth('phone');
    const onMoveDay = vi.fn();
    info(onMoveDay);

    const pencil = screen.getByRole('button', { name: words.moveDay });
    expect(screen.getByText(day).parentElement!.contains(pencil)).toBe(true);
    await userEvent.click(pencil);
    expect(onMoveDay).toHaveBeenCalledOnce();
  });
});

describe('the call and the map', () => {
  const customer = {
    ...waiting.customer,
    extra: { phone: '0908500029', address: '1 Lê Lợi' },
  };

  it('draws both at every width where the call is not asked to be a phone’s alone', () => {
    atWidth('wide');
    draw(<CallAndMap customer={customer} />);

    expect(screen.getByRole('link', { name: DICTIONARIES.en.myDeliveries.call })).toBeTruthy();
    expect(screen.getByRole('link', { name: DICTIONARIES.en.myDeliveries.mapButton })).toBeTruthy();
  });
});

describe('a delivery note’s box and goods with nothing to add', () => {
  it('draws the state’s own look where the company named neither a colour nor an icon', () => {
    draw(<StatusBox state="cancelled" colour={undefined} icon={undefined} title="Gone" />);
    expect(screen.getByText('Gone')).toBeTruthy();
  });

  it('counts the goods with no price and no sum, the colours chosen under them', () => {
    const [line] = waiting.lines;
    const { price: _price, amount: _amount, ...bare } = line;
    const colour = { key: 'colour', label: { vi: 'Màu', en: 'Colour' } };
    const cells = [{ of: { colour: 'Đỏ' }, quantity: line.quantity }];
    const picked = { ...bare, picks: { fields: [colour], cells } };
    draw(
      <NoteLines
        request={{ ...waiting, lines: [picked] }}
        codes={(_list, one) => one.code}
        prices
        totalShown={false}
      />,
    );

    // once, at the row's end, with no grey line under the name
    const figure = screen.getByText(`${line.quantity} ${line.unit}`);
    expect(figure.parentElement!.getAttribute('role')).toBe('listitem');
    expect(screen.getByText(/Đỏ/)).toBeTruthy();
    expect(screen.queryByText(words.total)).toBeNull();
  });
});
