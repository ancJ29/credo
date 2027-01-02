import { DAY_CLOSED } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { changeRequests } from '../../tests/deliveries';
import { openApp, type Spied } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { atWidth } from '../../tests/width';
import { type Api, ApiError } from '../api';
import { shownDay } from '../day';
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

/** A company that changes drivers and has a shop's place. */
const changing = (spied: Spied, original: Api) => {
  spied.getConfig.mockImplementation(async () => {
    const read = await original.getConfig();
    const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
    return { ...read, config: { ...read.config, changeDriver: true, shopPlace } };
  });
};

describe('what a change of a driver’s day says it came to', () => {
  const user = userEvent.setup({ delay: null });
  const waiting = waitingOf(today, driver.id);
  const open = async (
    count: number,
    override: (spied: Spied, original: Api) => void = () => undefined,
  ) => {
    atWidth('wide');
    openApp('/deliveries', {
      override: (spied, original) => {
        changing(spied, original);
        // the driver's one waiting note of the day, as many times over as asked
        const read = original.deliveriesCopy.bind(original);
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const reply = await read(day, version);
          if (!reply.changed) return reply;
          const records = reply.data.records.flatMap((doc) =>
            doc.record.driver.id === driver.id && doc.record.state === 'waiting'
              ? Array.from({ length: count }, (_, at) => ({
                  ...doc,
                  record: { ...doc.record, id: at ? `${doc.record.id}-${at}` : doc.record.id },
                }))
              : [doc],
          );
          return { ...reply, data: { ...reply.data, records } };
        });
        override(spied, original);
      },
    });
    const card = await screen.findByRole('region', { name: driver.name }, SLOW);
    await user.click(
      await within(card).findByRole('button', {
        name: (name) =>
          name === words.driverChange.day ||
          name === words.parts.rowActs.replace('{{name}}', driver.name),
      }),
    );
    const item = screen.queryByRole('menuitem', { name: words.driverChange.day });
    if (item) await user.click(item);
    return within(await screen.findByRole('dialog'));
  };
  const give = async (dialog: Awaited<ReturnType<typeof open>>) => {
    await user.click(await dialog.findByRole('radio', { name: other.name }));
    await user.click(dialog.getByRole('button', { name: words.parts.save }));
  };
  const line = (one: string, many: string, count: number) =>
    (count === 1 ? one : many).replace('{{count}}', String(count)).replace('{{name}}', other.name);

  it.each([0, 1, 2])(
    'counts the %i notes moved and those left out, with the sort press only where some moved',
    async (moved) => {
      const dialog = await open(3, (spied) =>
        spied.changeDayDriver.mockResolvedValue({
          moved: Array.from({ length: moved }, (_, at) => `${waiting[0]}-${at}`),
        }),
      );
      await give(dialog);

      const { movedOne, moved: many, leftOutOne, leftOut } = words.driverChange;
      const said = [moved > 0 && line(movedOne, many, moved), line(leftOutOne, leftOut, 3 - moved)]
        .filter(Boolean)
        .join(' ');
      expect(await screen.findByText(said, {}, SLOW)).toBeTruthy();
      // the list's own press leads to the sort page too: the line's is the second
      expect(screen.getAllByRole('link', { name: words.stops.sort })).toHaveLength(moved ? 2 : 1);
    },
    30_000,
  );

  it('offers no sort of the new driver’s day where it has one note waiting', async () => {
    const dialog = await open(3, (spied) => {
      const read = spied.deliveriesCopy.getMockImplementation()!;
      spied.deliveriesCopy.mockImplementation(async (day, version) => {
        const reply = await read(day, version);
        if (!reply.changed) return reply;
        const [kept] = today.filter((one) => one.driver.id === other.id && one.state === 'waiting');
        const records = reply.data.records.map((doc) =>
          doc.record.driver.id === other.id && doc.record.id !== kept.id
            ? { ...doc, record: { ...doc.record, state: 'delivered' as const } }
            : doc,
        );
        return { ...reply, data: { ...reply.data, records } };
      });
      spied.changeDayDriver.mockResolvedValue({ moved: [waiting[0]] });
    });
    await give(dialog);

    const moved = words.driverChange.movedOne.replace('{{name}}', other.name);
    await screen.findByText(moved.replace('{{count}}', '1'), { exact: false });
    // the list's own press alone
    expect(screen.getAllByRole('link', { name: words.stops.sort })).toHaveLength(1);
  }, 30_000);

  it('names the one note of a driver who has one', async () => {
    await open(1);

    const said = words.driverChange.lineOne
      .replace('{{name}}', driver.name)
      .replace('{{day}}', shownDay(DEMO_TODAY, 'en'))
      .replace('{{count}}', '1');
    expect(screen.getByRole('dialog').textContent).toContain(said);
  }, 30_000);

  it('says so where there is no other driver to give them to', async () => {
    const dialog = await open(1, (spied, original) => {
      spied.staffCopy.mockImplementation(async (version) => {
        const read = await original.staffCopy(version);
        if (!read.changed) return read;
        const people = read.data.people.filter(({ employee }) => employee.id === driver.id);
        return { ...read, data: { ...read.data, people } };
      });
    });

    expect(await dialog.findByText(words.driverChange.nobody, {}, SLOW)).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }, 30_000);
});

describe('a note’s own page', () => {
  const user = userEvent.setup({ delay: null });
  const note = today.find((one) => one.state === 'waiting')!;

  it('says a late note is late, leaves its day where the window is closed, and says a closed day refuses another driver', async () => {
    atWidth('wide');
    const { api } = openApp(`/deliveries/${note.id}`, {
      override: (spied, original) => {
        changing(spied, original);
        changeRequests(spied, original, (one) =>
          one.id === note.id ? { ...one, day: '2026-01-01' } : one,
        );
        spied.changeDriver.mockRejectedValue(new ApiError(409, true, null, DAY_CLOSED));
      },
    });

    await screen.findByRole('button', { name: words.orders.moveDay }, SLOW);
    expect(document.querySelector('[data-mark="late"]')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.moveDay }));
    await user.click(await screen.findByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.moveDelivery).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: words.driverChange.change }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(await dialog.findByRole('radio', { name: other.name }));
    await user.click(dialog.getByRole('button', { name: words.parts.save }));
    expect(await dialog.findByText(words.driverChange.closed)).toBeTruthy();
  }, 30_000);
});

describe('a note’s own page on a phone', () => {
  it('offers the change of driver beside them', async () => {
    atWidth('phone');
    const note = today.find((one) => one.state === 'waiting')!;
    openApp(`/deliveries/${note.id}`, { override: changing });

    await userEvent.click(
      await screen.findByRole('button', { name: words.driverChange.change }, SLOW),
    );
    expect(await screen.findByRole('dialog')).toBeTruthy();
  }, 30_000);
});
