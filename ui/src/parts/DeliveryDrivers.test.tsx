import { ALL_SHOWN, type StaffSetupDoc } from '@credo/shared';
import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { withTicks } from './DeliveryDrivers';
import { SLOW } from '../../tests/wait';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const PATH = '/settings/deliveries';
const RIGHT = 'deliveries.canDeliver';
const ARRANGE = 'deliveries.canArrange';
const company = { language: 'vi' } as const;

const box = (name: string) => screen.findByRole<HTMLInputElement>('checkbox', { name });
const save = () => screen.getByRole('button', { name: words.settings.save });
/** The page once the setup and the people are read. */
async function ready() {
  await screen.findByRole('heading', { level: 3, name: words.drivers.title });
  await box('Giao hàng');
  await screen.findByText(/^Hiện có thể chỉ định: /);
}
const named = (text: string) => words.drivers.names.replace('{{names}}', text);

describe('Settings › Delivery requests, who may be named a driver', () => {
  it(
    'ticks the departments that hold the right, names the people it gives and the others a position or their own rights give',
    SLOW,
    async () => {
      openApp(PATH, company);
      await ready();

      expect((await box('Giao hàng')).checked).toBe(true);
      expect((await box('Kho')).checked).toBe(false);
      expect((await box('Văn phòng')).checked).toBe(false);
      expect(screen.queryByText(words.drivers.everybody)).toBeNull();
      // nothing is changed, so the page's save bar is not drawn
      expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
      expect(screen.getByText(named('Võ Thanh Tùng, Đặng Hoài Nam'))).toBeTruthy();
    },
  );

  it(
    'on a phone folds the codes and the drivers, each with what it holds, and a save opens on what it came to',
    SLOW,
    async () => {
      atWidth('phone');
      openApp(PATH, company);
      const drivers = await screen.findByRole('button', { name: words.drivers.title });
      const code = screen.getByRole('button', { name: words.documents.deliveriesTitle });
      expect(document.body.textContent).toMatch(/GH-\d{6}-001/);
      expect(drivers.textContent).toContain('Giao hàng');
      expect(code.getAttribute('aria-expanded')).toBe('false');
      expect(drivers.getAttribute('aria-expanded')).toBe('false');

      await user.click(drivers);
      await user.click(await box('Giao hàng'));
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(
        screen.getByRole('button', { name: words.drivers.title }).getAttribute('aria-expanded'),
      ).toBe('true');
    },
  );

  it(
    'is drawn only where Staff is open too: the drivers are saved with the staff setup, and the codes above it stay',
    SLOW,
    async () => {
      openApp(PATH, {
        ...company,
        override: (api, original) =>
          api.getConfig.mockImplementation(async () => ({
            ...(await original.getConfig()),
            shown: { ...ALL_SHOWN, staff: false },
          })),
      });

      expect(
        await screen.findByRole('textbox', { name: words.setup.numberingPrefix }),
      ).toBeTruthy();
      expect(screen.queryByRole('heading', { level: 3, name: words.drivers.title })).toBeNull();
    },
  );

  it(
    'saves a tick on that department alone, keeps every other right and unit as stored, and names the new drivers',
    SLOW,
    async () => {
      const { api } = openApp(PATH, company);
      await ready();
      const before = await api.getStaffSetup();
      const kept = before.setup.departments.find((department) => department.name === 'Kho');
      await user.click(await box('Kho'));
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      await waitFor(() =>
        expect(
          screen.getByText(/^Hiện có thể chỉ định: /).textContent?.split(', ').length,
        ).toBeGreaterThan(2),
      );
      const sent = api.saveStaffSetup.mock.calls[0]?.[0];
      const sentKho = sent?.departments.find((department) => department.name === 'Kho');
      expect(sentKho?.permissions).toEqual({ ...kept?.permissions, [RIGHT]: true });
      expect(sent?.departments.filter((department) => department.name !== 'Kho')).toEqual(
        before.setup.departments
          .filter((department) => department.name !== 'Kho')
          .map(({ id, name, extra, permissions }) => ({ id, name, extra, permissions })),
      );
      expect(sent?.positions).toEqual(
        before.setup.positions.map(({ id, name, extra, permissions }) => ({
          id,
          name,
          extra,
          permissions,
        })),
      );
      expect(api.saveStaffSetup.mock.calls[0]?.[1]).toBe(before.version);
      const after = await api.getStaffSetup();
      expect(after.setup.departments.find((department) => department.name === 'Kho')).toMatchObject(
        { permissions: { ...kept?.permissions, [RIGHT]: true } },
      );
      // the people of Kho are now among the names, and the form is drawn anew over the saved setup
      // nothing is changed, so the page's save bar is not drawn
      expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
      expect((await box('Kho')).checked).toBe(true);
    },
  );

  it('takes the right away from a department that held it when it is unticked', SLOW, async () => {
    const { api } = openApp(PATH, company);
    await ready();
    await user.click(await box('Giao hàng'));
    await user.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const sent = api.saveStaffSetup.mock.calls[0]?.[0];
    expect(sent?.departments.find((department) => department.name === 'Giao hàng')).toMatchObject({
      permissions: {},
    });
    expect((await box('Giao hàng')).checked).toBe(false);
    expect(await screen.findByText(words.drivers.nobody)).toBeTruthy();
  });

  it('says so when the setup changed meanwhile, and reads the newer one again', SLOW, async () => {
    openApp(PATH, { ...company, cue: 'saveStaffSetup:409' });
    await ready();
    await user.click(await box('Kho'));
    await user.click(save());

    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
    expect((await box('Kho')).checked).toBe(false);
  });

  it('says a save that failed and keeps the ticks; said once', SLOW, async () => {
    openApp(PATH, { ...company, cue: 'saveStaffSetup:503' });
    await ready();
    await user.click(await box('Kho'));
    await user.click(save());

    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
    expect((await box('Kho')).checked).toBe(true);
  });

  it(
    'says where the common rights give the right to everybody, ticks every department and counts only the ones a position or a person adds',
    SLOW,
    async () => {
      const { api } = openApp(PATH, {
        ...company,
        override: (spied, original) => {
          spied.getStaffSetup.mockImplementation(async (): Promise<StaffSetupDoc> => {
            const doc = await original.getStaffSetup();
            return {
              ...doc,
              setup: {
                ...doc.setup,
                base: { [RIGHT]: true },
                departments: doc.setup.departments.map((department) =>
                  department.name === 'Kho'
                    ? { ...department, permissions: { ...department.permissions, [RIGHT]: false } }
                    : department,
                ),
              },
            };
          });
        },
      });
      expect((await box('Giao hàng')).checked).toBe(true);
      expect((await box('Văn phòng')).checked).toBe(true);
      expect((await box('Kho')).checked).toBe(false);
      // one department is refused, so not everybody may be named
      expect(screen.queryByText(words.drivers.everybody)).toBeNull();

      // a tick equal to what the common rights give is stored as none, a refusal as a refusal
      await user.click(await box('Kho'));
      expect(screen.getByText(words.drivers.everybody)).toBeTruthy();
      await user.click(save());
      await screen.findByText(words.settings.savedMark);
      const sent = api.saveStaffSetup.mock.calls[0]?.[0];
      expect(
        sent?.departments.find((department) => department.name === 'Kho')?.permissions,
      ).not.toHaveProperty(RIGHT);
      expect(sent?.base).toEqual({ [RIGHT]: true });
    },
  );

  it(
    'names how many people a position or their own rights give, outside the departments ticked',
    SLOW,
    async () => {
      openApp(PATH, {
        ...company,
        override: (spied, original) => {
          spied.getStaffSetup.mockImplementation(async (): Promise<StaffSetupDoc> => {
            const doc = await original.getStaffSetup();
            return {
              ...doc,
              setup: {
                ...doc.setup,
                departments: doc.setup.departments.map((department) =>
                  department.name === 'Giao hàng' ? { ...department, permissions: {} } : department,
                ),
                positions: doc.setup.positions.map((position) =>
                  position.name === 'Thực tập'
                    ? { ...position, permissions: { ...position.permissions, [RIGHT]: true } }
                    : position,
                ),
              },
            };
          });
        },
      });
      await screen.findByRole('heading', { level: 3, name: words.drivers.title });
      expect(await screen.findByText(/người khác được chỉ định nhờ vị trí/)).toBeTruthy();
      // the way to the staff setup, where a position or a person's own rights are edited
      const links = screen.getAllByRole('link', { name: words.settings.group.staff.name });
      expect(links.some((link) => link.getAttribute('href') === '/settings/staff')).toBe(true);
    },
  );

  it(
    'counts the people a person’s own rights give, in the plural, where more than one',
    SLOW,
    async () => {
      openApp(PATH, {
        ...company,
        override: (spied, original) => {
          spied.getStaffSetup.mockImplementation(async (): Promise<StaffSetupDoc> => {
            const doc = await original.getStaffSetup();
            return {
              ...doc,
              setup: {
                ...doc.setup,
                departments: doc.setup.departments.map((department) => ({
                  ...department,
                  permissions: {},
                })),
                positions: doc.setup.positions.map((position) => ({
                  ...position,
                  permissions: { [RIGHT]: true },
                })),
              },
            };
          });
        },
      });
      expect(await screen.findByText(/^[2-9]\d* người khác/)).toBeTruthy();
    },
  );

  it(
    'draws no ticks while the people are not held, and keeps the numbering form',
    SLOW,
    async () => {
      openApp(PATH, {
        ...company,
        override: (spied) => {
          spied.staffCopy.mockImplementation(() => new Promise(() => undefined));
        },
      });
      await screen.findByRole('textbox', { name: words.setup.numberingPrefix });
      expect(screen.queryByRole('heading', { level: 3, name: words.drivers.title })).toBeNull();
      // no department is ticked or unticked (the slip's own tick is another section's)
      for (const name of ['Giao hàng', 'Kho', 'Văn phòng']) {
        expect(screen.queryByRole('checkbox', { name })).toBeNull();
      }
    },
  );

  it('reads a refused save as failed', SLOW, async () => {
    openApp(PATH, { ...company, cue: 'saveStaffSetup:403' });
    await ready();
    await user.click(await box('Kho'));
    await user.click(save());

    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
  });

  it(
    'draws no department where the company has none, and says the common rights give it to everybody',
    SLOW,
    async () => {
      openApp(PATH, { ...company, empty: true, noStaff: true });
      expect(await screen.findByText(words.drivers.everybody)).toBeTruthy();
      expect(screen.getByText(words.setup.none)).toBeTruthy();
      const drivers = screen
        .getByRole('heading', { level: 3, name: words.drivers.title })
        .closest('section')!;
      expect(within(drivers).queryByRole('checkbox')).toBeNull();
    },
  );

  describe('a person with no department', () => {
    const NO_DEPARTMENT = 'Bùi Ngọc Anh';
    const withBase = (ticked: boolean) =>
      openApp(PATH, {
        ...company,
        override: (spied, original) => {
          spied.getStaffSetup.mockImplementation(async (): Promise<StaffSetupDoc> => {
            const doc = await original.getStaffSetup();
            return {
              ...doc,
              setup: {
                ...doc.setup,
                base: { [RIGHT]: true },
                departments: doc.setup.departments.map((department) => ({
                  ...department,
                  permissions: department.name === 'Giao hàng' && ticked ? { [RIGHT]: true } : {},
                })),
              },
            };
          });
        },
      });

    it('is named where the company has ticked no department', SLOW, async () => {
      withBase(false);
      expect(
        await screen.findByText(new RegExp(`^Hiện có thể chỉ định: .*${NO_DEPARTMENT}`)),
      ).toBeTruthy();
    });

    it(
      'is left out of the names and of the people counted once a department is ticked',
      SLOW,
      async () => {
        withBase(true);
        await ready();
        const line = screen.getByText(/^Hiện có thể chỉ định: /).textContent ?? '';
        expect(line).toContain('Võ Thanh Tùng');
        expect(line).not.toContain(NO_DEPARTMENT);
        expect(screen.queryByText(/người khác được chỉ định nhờ vị trí/)).toBeNull();
      },
    );
  });

  it('says nobody can be named where no one holds the right', SLOW, async () => {
    openApp(PATH, { ...company, noDrivers: true });
    expect(await screen.findByText(words.drivers.nobody)).toBeTruthy();
  });

  it(
    'is drawn for the root alone: a person who is not the root is told it is forbidden',
    SLOW,
    async () => {
      openApp(PATH, { as: 'EMP-0001', language: 'vi' });
      expect(await screen.findByRole('heading', { name: words.forbidden.title })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: words.drivers.title })).toBeNull();
    },
  );
});

describe('withTicks', () => {
  it('lays a tick on the departments named alone and leaves a department with no tick as it was', () => {
    const [kho, office] = DEMO_STAFF_SETUP.departments;
    const sent = withTicks(DEMO_STAFF_SETUP, { [kho.id]: true });
    expect(sent.departments[0]?.permissions).toEqual({ ...kho.permissions, [RIGHT]: true });
    expect(sent.departments[1]?.permissions).toEqual(office.permissions);
    expect(sent).not.toHaveProperty('fields');
  });

  it('sends the common layer, the fields and the numbering of a company as they were read', () => {
    const sent = withTicks({ ...DEMO_STAFF_SETUP, base: { 'orders.canView': true } }, {});
    expect(sent.base).toEqual({ 'orders.canView': true });
    expect(sent.numbering).toEqual(DEMO_STAFF_SETUP.numbering);
    expect(sent.customFields).toEqual(DEMO_STAFF_SETUP.customFields);
    const bare = withTicks({ departments: [], positions: [], extra: {} }, {});
    expect(bare).toEqual({ departments: [], positions: [], extra: {} });
  });

  it('lays who drives and who arranges each on its own, the other right and every other unit as read', () => {
    const [kho, office] = DEMO_STAFF_SETUP.departments;
    const driving = withTicks(DEMO_STAFF_SETUP, { [kho.id]: true });
    const arranging = withTicks(DEMO_STAFF_SETUP, {}, { [kho.id]: true });
    expect(driving.departments[0]?.permissions).toEqual({ ...kho.permissions, [RIGHT]: true });
    expect(arranging.departments[0]?.permissions).toEqual({ ...kho.permissions, [ARRANGE]: true });
    expect(arranging.departments[1]?.permissions).toEqual(office.permissions);
    expect(arranging.positions).toEqual(driving.positions);
  });

  it('stores a tick equal to the company layer as none', () => {
    const [kho] = DEMO_STAFF_SETUP.departments;
    const layered = {
      ...DEMO_STAFF_SETUP,
      base: { [ARRANGE]: true },
      departments: [{ ...kho, permissions: { ...kho.permissions, [ARRANGE]: false } }],
    };
    const sent = withTicks(layered, {}, { [kho.id]: true });
    expect(sent.departments[0]?.permissions).toEqual(kho.permissions);
  });
});

describe('Settings › Delivery requests, who may arrange', () => {
  const shop = { address: '1 Lê Lợi', lat: 10.77, lng: 106.7 };

  it('is not asked where the company set no shop’s place', SLOW, async () => {
    openApp(PATH, company);
    await ready();
    expect(screen.queryByRole('heading', { name: words.drivers.arrangeTitle })).toBeNull();
  });

  it('saves a driver tick and an arranger tick in one save', SLOW, async () => {
    const { api } = openApp(PATH, {
      ...company,
      override: (spied, original) =>
        spied.getConfig.mockImplementation(async () => {
          const doc = await original.getConfig();
          return { ...doc, config: { ...doc.config, shopPlace: shop } };
        }),
    });
    const title = await screen.findByRole('heading', {
      level: 3,
      name: words.drivers.arrangeTitle,
    });
    const section = within(title.closest('section')!);
    const before = (await api.getStaffSetup()).setup;
    await user.click(section.getByRole('checkbox', { name: 'Kho' }));
    await user.click(screen.getAllByRole('checkbox', { name: 'Văn phòng' })[0]);
    await user.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.saveStaffSetup).toHaveBeenCalledTimes(1);
    const sent = vi.mocked(api.saveStaffSetup).mock.calls[0][0];
    const layer = (name: string) => sent.departments.find((one) => one.name === name)!.permissions;
    const was = (name: string) => before.departments.find((one) => one.name === name)!.permissions;
    expect(layer('Kho')).toEqual({ ...was('Kho'), [ARRANGE]: true });
    expect(layer('Văn phòng')).toEqual({ ...was('Văn phòng'), [RIGHT]: true });
  });

  it(
    'says of a department that may not view delivery notes what arranging needs',
    SLOW,
    async () => {
      openApp(PATH, {
        ...company,
        override: (spied, original) => {
          spied.getConfig.mockImplementation(async () => {
            const doc = await original.getConfig();
            return { ...doc, config: { ...doc.config, shopPlace: shop } };
          });
          spied.getStaffSetup.mockImplementation(async () => {
            const read = await original.getStaffSetup();
            const departments = read.setup.departments.map((one) =>
              one.name === 'Kho'
                ? { ...one, permissions: { ...one.permissions, 'deliveries.canView': false } }
                : one,
            );
            return { ...read, setup: { ...read.setup, departments } };
          });
        },
      });

      const title = await screen.findByRole('heading', {
        level: 3,
        name: words.drivers.arrangeTitle,
      });
      expect(screen.queryByText(words.drivers.arrangeNeedsView)).toBeNull();
      const section = within(title.closest('section')!);
      await user.click(section.getByRole('checkbox', { name: 'Kho' }));

      expect(screen.getByText(words.drivers.arrangeNeedsView)).toBeTruthy();
    },
  );

  it('takes the ticks back by “Hoàn tác”, saving nothing', SLOW, async () => {
    const { api } = openApp(PATH, company);
    const saved = vi.spyOn(api, 'saveStaffSetup');
    await ready();

    await user.click(await box('Kho'));
    await user.click(screen.getByRole('button', { name: words.settings.undo }));

    expect((await box('Kho')).checked).toBe(false);
    expect((await box('Giao hàng')).checked).toBe(true);
    expect(saved).not.toHaveBeenCalled();
  });
});
