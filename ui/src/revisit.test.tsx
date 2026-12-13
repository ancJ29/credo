import { DEMO_CUSTOMERS } from '@credo/shared/demo';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docIn } from '../tests/lists';
import { openApp, openFromList } from '../tests/open';
import type { Api } from './api';
import { DICTIONARIES } from './i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);

afterEach(() => {
  vi.useRealTimers();
});

describe('a screen left open', () => {
  it('Draws within a minute what someone else saved, with nothing pressed: one ask names the list that moved, and that list alone is read again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    const { id, code } = DEMO_CUSTOMERS[0];
    let other!: Api;
    const { api } = openApp('/customers', {
      override: (_spied, original) => {
        other = original;
      },
    });
    await screen.findByText(code);
    expect(api.checkCopies).not.toHaveBeenCalled();

    const read = await docIn(other, 'customers', id);
    await other.saveCustomer(id, { version: read.v, name: 'Tên người khác đặt', extra: {} });
    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(await screen.findByText('Tên người khác đặt')).toBeTruthy();
    expect(api.checkCopies).toHaveBeenCalledOnce();
    expect(api.customersCopy).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(api.checkCopies).toHaveBeenCalledTimes(2);
    expect(api.customersCopy).toHaveBeenCalledTimes(2);
  });
});

describe('a screen visited again', () => {
  it('Staff, a person and back: the list is drawn at once from its last check, with no spinner and no new check inside the minute', async () => {
    const drawn = openApp('/staff');
    await screen.findAllByText('Nguyễn Thị Lan');
    await openFromList('Nguyễn Thị Lan');
    await screen.findByRole('heading', { level: 3, name: words.person.basic });
    await user.click(menu().getByRole('link', { name: words.nav.staff }));

    expect(screen.getAllByRole('button', { name: 'Nguyễn Thị Lan' }).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(words.common.loading)).toBeNull();
    expect(drawn.api.staffCopy).toHaveBeenCalledTimes(1);
  });
});
