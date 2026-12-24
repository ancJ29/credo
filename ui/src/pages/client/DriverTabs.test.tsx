import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { encodeState } from '../../addressState';
import { DICTIONARIES } from '../../i18n';

const TUNG = 'EMP-0005';
const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const urgentToggle = () => screen.findByRole('button', { name: words.myDeliveries.onlyUrgent });
const dayFilter = (day: string) =>
  screen.findByRole('button', { name: words.myDeliveries.filterDay.replace('{{day}}', day) });
const tabNamed = (name: string) => screen.findByRole('tab', { name: new RegExp(`^${name}`) });
const cards = () => screen.queryAllByTestId('driver-card');
/** A delivery's page's ways back to the list: the link and the bar's press. */
const back = async () => (await screen.findAllByRole('link', { name: words.myDeliveries.back }))[0];

describe('the driver’s tabs on a phone', () => {
  it('a company with its own steps gives a driver four tabs, each drawn whole with its count, in one list', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: TUNG, language: 'vi', ownStatuses: true });

    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        expect.stringMatching(/^Chờ lấy hàng\d+$/),
        expect.stringMatching(/^Đang giao\d+$/),
        expect.stringMatching(/^Đã giao\d+$/),
        expect.stringMatching(/^Không giao\d+$/),
      ]),
    );
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
  });
});

describe('the driver’s list comes back as it was left', () => {
  it('the day and “only urgent” and the tab survive a delivery opened and left by its way back', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: TUNG, language: 'vi' });
    await user.click(await dayFilter(words.myDeliveries.allDays));
    await user.click(await screen.findByRole('radio', { name: words.orders.dayToday }));
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    const first = cards()[0];
    await user.click(first);
    await user.click(await back());

    expect(await dayFilter(words.orders.dayToday)).toBeTruthy();
    expect((await urgentToggle()).getAttribute('aria-pressed')).toBe('false');

    await user.click(await urgentToggle());
    await user.click(await tabNamed(words.myDeliveries.tabNot));
    await user.click(await tabNamed(words.orders.state.delivered));
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    await user.click(cards()[0]);
    // the delivered one's main press leads to the list too
    await user.click(await screen.findByRole('link', { name: words.myDeliveries.toList }));

    const open = await tabNamed(words.orders.state.delivered);
    expect(open.getAttribute('aria-selected')).toBe('true');
    await user.click(screen.getAllByRole('tab')[0]);
    expect((await urgentToggle()).getAttribute('aria-pressed')).toBe('true');
    expect(await dayFilter(words.orders.dayToday)).toBeTruthy();
  });

  it('says nothing matches the filter, and “Bỏ lọc” clears the day and “only urgent” but keeps the tab', async () => {
    atWidth('phone');
    const tab = 'waiting';
    openApp(`/my-deliveries?tab=${tab}&f=${encodeState({ day: 'later', urgent: true })}`, {
      as: TUNG,
      language: 'vi',
    });
    expect(await screen.findByText(words.notesBar.noMatch)).toBeTruthy();
    expect(screen.queryByText(words.myDeliveries.tabEmpty)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    expect((await urgentToggle()).getAttribute('aria-pressed')).toBe('false');
    expect(await dayFilter(words.myDeliveries.allDays)).toBeTruthy();
    expect(screen.getAllByRole('tab')[0].getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText(words.notesBar.noMatch)).toBeNull();
  });

  it('reads its filter from the address, and a part it does not know is not set', async () => {
    atWidth('phone');
    openApp(`/my-deliveries?f=${encodeState({ day: 'someday', urgent: true })}`, {
      as: TUNG,
      language: 'vi',
    });
    expect((await urgentToggle()).getAttribute('aria-pressed')).toBe('true');
    expect(await dayFilter(words.myDeliveries.allDays)).toBeTruthy();
  });
});
