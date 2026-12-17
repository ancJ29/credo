import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { atWidth, type Width } from '../../tests/width';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi.firstSetup;
const user = userEvent.setup({ delay: null });

const setupLine = () => screen.queryByText(words.reminderSetup);
const namesLine = (count: number) =>
  screen.queryByText(words.reminderNames.replace('{{count}}', String(count)));
const quietButton = () => screen.getByRole('button', { name: words.reminderQuiet });

/** Buttons that move the address as a person's own clicks through the menu would. */
function Go() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => void navigate('/staff')}>to-staff</button>
      <button onClick={() => void navigate('/orders')}>to-orders</button>
    </>
  );
}
const goStaff = async () => user.click(await screen.findByRole('button', { name: 'to-staff' }));
const goOrders = async () => user.click(await screen.findByRole('button', { name: 'to-orders' }));

/** The list of a company put off, at a width. */
async function listed(width: Width, options: Parameters<typeof openApp>[1] = {}) {
  atWidth(width);
  const app = openApp('/staff', {
    language: 'vi',
    firstSetup: 'off',
    beside: <Go />,
    ...options,
  });
  await screen.findByRole('heading', { name: DICTIONARIES.vi.staff.title });
  return app;
}

describe.each<[string, Width]>([
  ['390', 'phone'],
  ['768', 'rows'],
  ['1280', 'wide'],
])('the setup reminder at %s', (_name, width) => {
  it('is one line over the list, its words, "Thiết lập" to the setup and "Không hiện lại", with no filled button', async () => {
    await listed(width);

    expect(await screen.findByText(words.reminderSetup)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.reminderSetupAct }).getAttribute('href')).toBe(
      '/first-setup',
    );
    expect(quietButton().getAttribute('data-meaning')).toBe('quiet');
    expect(
      screen.getByRole('link', { name: words.reminderSetupAct }).getAttribute('data-meaning'),
    ).toBe('other');
    expect(screen.queryByText(words.reminderNamesAct)).toBeNull();
  });
});

describe('the reminders on the staff list', () => {
  it('draws nothing for a company asked at its opening, never put off', async () => {
    atWidth('phone');
    openApp('/staff', { language: 'vi', firstSetup: 'open', beside: <Go /> });
    await screen.findByRole('heading', { name: words.title });

    expect(setupLine()).toBeNull();
  });

  it('draws nothing in a company that holds no first setup', async () => {
    atWidth('phone');
    openApp('/staff', { language: 'vi', beside: <Go /> });
    await screen.findByRole('heading', { name: DICTIONARIES.vi.staff.title });
    await screen.findAllByText(/NV|USR|Nguyễn|Trần|Lê/);

    expect(setupLine()).toBeNull();
    expect(screen.queryByRole('button', { name: words.reminderQuiet })).toBeNull();
  });

  it('"Không hiện lại" takes the line away at the press and writes the word, and the other reminder is not touched', async () => {
    const { api } = await listed('phone');
    await screen.findByText(words.reminderSetup);

    await user.click(quietButton());

    expect(setupLine()).toBeNull();
    expect(api.quietFirstSetup).toHaveBeenCalledWith('setup');
    expect(api.quietFirstSetup).toHaveBeenCalledTimes(1);
  });

  it('brings the line back where the call fails', async () => {
    await listed('phone', {
      override: (spied) => spied.quietFirstSetup.mockRejectedValue(new ApiError(null)),
    });
    await screen.findByText(words.reminderSetup);

    await user.click(quietButton());

    expect(await screen.findByText(words.reminderSetup)).toBeTruthy();
  });

  it('on a phone, from "Tạo đơn hàng luôn" to the line, the setup, the list opened again with the names reminder, and gone for good', async () => {
    atWidth('phone');
    const { api } = openApp('/orders', {
      language: 'vi',
      firstSetup: 'open',
      beside: <Go />,
    });
    await user.click(await screen.findByRole('button', { name: words.toOrder }));
    await goStaff();
    expect(await screen.findByText(words.reminderSetup)).toBeTruthy();

    // the setup works from the line, and what it makes is said, with no reminder beside the notice
    await user.click(screen.getByRole('link', { name: words.reminderSetupAct }));
    const counts = await screen.findAllByRole('textbox', { name: words.number });
    await user.type(counts[0], '2');
    await user.click(screen.getByRole('button', { name: words.create.replace('{{count}}', '2') }));
    expect(await screen.findByText(words.madeNext)).toBeTruthy();
    expect(setupLine()).toBeNull();
    expect(namesLine(2)).toBeNull();
    await user.click(screen.getByRole('button', { name: DICTIONARIES.vi.parts.close }));
    expect(namesLine(2)).toBeNull();

    // opened again: only the names, the setup done
    await goOrders();
    await goStaff();
    expect(await screen.findByText(words.reminderNames.replace('{{count}}', '2'))).toBeTruthy();
    expect(setupLine()).toBeNull();
    expect(screen.getByRole('link', { name: words.reminderNamesAct }).getAttribute('href')).toBe(
      '/staff/names',
    );
    await user.click(quietButton());
    expect(namesLine(2)).toBeNull();
    expect(api.quietFirstSetup).toHaveBeenLastCalledWith('names');

    // opened again: kept
    await goOrders();
    await goStaff();
    await screen.findByRole('heading', { name: DICTIONARIES.vi.staff.title });
    expect(namesLine(2)).toBeNull();
  });
});

describe('the names reminder', () => {
  it('says one person in the singular, and not the owner', async () => {
    atWidth('phone');
    openApp('/first-setup', { language: 'vi', firstSetup: 'open', beside: <Go /> });
    const counts = await screen.findAllByRole('textbox', { name: words.number });
    await user.type(counts[0], '1');
    await user.click(screen.getByRole('button', { name: words.create.replace('{{count}}', '1') }));
    await screen.findByText(words.madeNext);
    await goOrders();
    await goStaff();

    expect(await screen.findByText(words.reminderNamesOne.replace('{{count}}', '1'))).toBeTruthy();
    expect(setupLine()).toBeNull();
  });

  it('is not drawn above a message of the list’s own, and the message is said', async () => {
    atWidth('phone');
    openApp(
      { pathname: '/staff', state: { saved: { named: 2, skipped: 0 } } },
      { language: 'vi', firstSetup: 'off', beside: <Go /> },
    );

    expect(await screen.findByText('Đã lưu tên 2 người.')).toBeTruthy();
    expect(setupLine()).toBeNull();
    expect(screen.queryByRole('button', { name: words.reminderQuiet })).toBeNull();
  });
});

describe('where nobody holds the setup', () => {
  it('draws nothing while the people are still being read', async () => {
    atWidth('phone');
    openApp('/staff', {
      language: 'vi',
      firstSetup: 'off',
      beside: <Go />,
      override: (spied) => spied.staffCopy.mockReturnValue(new Promise(() => undefined)),
    });
    await screen.findByRole('heading', { name: DICTIONARIES.vi.staff.title });

    expect(setupLine()).toBeNull();
  });
});
