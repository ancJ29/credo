import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { waitingOf } from './DriverChange';

const words = DICTIONARIES.en;
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const driver = today.find((one) => one.state === 'waiting')!.driver;
const other = today.find((one) => one.driver.id !== driver.id)!.driver;

describe('a driver’s whole day given to another', () => {
  it('moves the notes of theirs that wait, named at the press, to the driver picked, and says so', async () => {
    atWidth('wide');
    const user = userEvent.setup({ delay: null });
    const { api } = openApp('/deliveries', {
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return { ...read, config: { ...read.config, changeDriver: true } };
        });
        // the fake keeps its own settings: on there too, so that the notes do move
        spied.changeDayDriver.mockImplementation(async (day, request) => {
          const { config, version } = await original.getConfig();
          await original.saveConfig({ ...config, changeDriver: true }, version);
          return original.changeDayDriver(day, request);
        });
      },
    });
    const card = await screen.findByRole('region', { name: driver.name }, SLOW);
    const act = await within(card).findByRole('button', {
      name: (name) =>
        name === words.driverChange.day ||
        name === words.parts.rowActs.replace('{{name}}', driver.name),
    });
    await user.click(act);
    const item = screen.queryByRole('menuitem', { name: words.driverChange.day });
    if (item) await user.click(item);
    // a window left moves nothing
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(act);
    const again = screen.queryByRole('menuitem', { name: words.driverChange.day });
    if (again) await user.click(again);
    const dialog = within(await screen.findByRole('dialog'));
    // nothing is written at a pick
    await user.click(await dialog.findByRole('radio', { name: other.name }));
    expect(api.changeDayDriver).not.toHaveBeenCalled();
    await user.click(dialog.getByRole('button', { name: words.parts.save }));

    const notes = waitingOf(today, driver.id);
    expect(notes).not.toHaveLength(0);
    expect(api.changeDayDriver).toHaveBeenCalledExactlyOnceWith(DEMO_TODAY, {
      driver: driver.id,
      to: other.id,
      notes,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const said = notes.length === 1 ? words.driverChange.movedOne : words.driverChange.moved;
    expect(
      await screen.findByText(
        said.replace('{{count}}', String(notes.length)).replace('{{name}}', other.name),
      ),
    ).toBeTruthy();
  }, 30_000);
});

describe('one note given to another driver from its page', () => {
  it('stores the driver picked over the note as it stands, and the page names them; a window left stores nothing', async () => {
    atWidth('wide');
    const user = userEvent.setup({ delay: null });
    const note = today.find((one) => one.state === 'waiting')!;
    const { api } = openApp(`/deliveries/${note.id}`, {
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return { ...read, config: { ...read.config, changeDriver: true } };
        });
        spied.changeDriver.mockImplementation(async (id, request) => {
          const { config, version } = await original.getConfig();
          await original.saveConfig({ ...config, changeDriver: true }, version);
          return original.changeDriver(id, request);
        });
      },
    });
    const ask = () =>
      screen.findByRole('button', { name: words.driverChange.change }, SLOW).then(user.click);
    await ask();
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.changeDriver).not.toHaveBeenCalled();

    await ask();
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(await dialog.findByRole('radio', { name: other.name }));
    await user.click(dialog.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.changeDriver).toHaveBeenCalledExactlyOnceWith(note.id, {
      version: expect.any(String) as string,
      driverId: other.id,
    });
    expect(
      await screen.findByText(words.driverChange.done.replace('{{name}}', other.name)),
    ).toBeTruthy();
  }, 30_000);
});
