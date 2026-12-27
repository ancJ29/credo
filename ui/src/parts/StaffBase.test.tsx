import { PERMISSIONS, type SaveStaffSetupRequest, type StaffSetup } from '@credo/shared';
import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { openApp } from '../../tests/open';
import { DICTIONARIES } from '../i18n';
import { StaffForm } from './StaffSettings';
import { RIGHT_TICKS } from '../../tests/rights';
import { SLOW } from '../../tests/wait';

const words = DICTIONARIES.vi;
const PATH = '/settings/staff';
const user = userEvent.setup({ delay: null });

const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
const save = () => screen.getByRole('button', { name: words.settings.save });
const ORDERS = words.permissions.orders_canView;
const CUSTOMERS = words.permissions.customers_canView;
const STAFF = words.permissions.staff_canView;
const PAYMENTS = words.permissions.payments_canEdit;
const PERSONAL = words.permissions.staff_canSeePersonal;
const ARRANGE = words.permissions.deliveries_canArrange;
/** The boxes of a form left unticked. */
const unticked = (boxes: HTMLInputElement[]) => boxes.filter((box) => !box.checked);

/** The page once the setup is read. */
const ready = async () => {
  await screen.findByRole('heading', { level: 2, name: words.settings.group.staff.name });
  await waitFor(() => expect(screen.queryByLabelText(words.common.loading)).toBeNull());
  await screen.findByRole('button', { name: edit(words.setup.baseRow) });
};
/** A row opened by its pencil: what is under it. */
async function opened(name: string) {
  await user.click(await screen.findByRole('button', { name: edit(name) }));
  return within(screen.getByRole('group', { name: edit(name) }));
}
type Inside = { getByRole: (role: string, options: { name: string }) => HTMLElement };
const tick = (inside: Inside, name: string) =>
  inside.getByRole('checkbox', { name }) as HTMLInputElement;
/** What a form's save is called with. */
const saved = () => vi.fn<(setup: SaveStaffSetupRequest['setup']) => void>();
const dotted = (box: HTMLElement) =>
  document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent ?? null;
const company = { empty: true, noStaff: true, language: 'vi' } as const;

describe('Settings › Staff, where the company holds the layer everybody has', () => {
  it('draws it first, as one closed row that opens the same boxes, every right ticked but recording payments and seeing personal items', async () => {
    openApp(PATH, company);
    await ready();

    expect(screen.getByText(words.setup.base)).toBeTruthy();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles[0]).toBe(words.setup.base);
    expect(screen.queryByRole('group', { name: edit(words.setup.baseRow) })).toBeNull();
    // fixed: no act adds a second row
    expect(screen.queryByRole('button', { name: words.setup.add })).not.toBeNull();
    const base = await opened(words.setup.baseRow);
    const ticks = base.getAllByRole<HTMLInputElement>('checkbox');
    // every right of the catalogue, and the tick before each box of more than one right
    expect(ticks).toHaveLength(RIGHT_TICKS);
    // the three rights, and the ticks before the staff's and the deliveries' groups, mixed and so read as unticked
    expect(unticked(ticks)).toHaveLength(5);
    expect(unticked(ticks)).toContain(tick(base, ARRANGE));
    expect(unticked(ticks)).toContain(tick(base, PAYMENTS));
    expect(unticked(ticks)).toContain(tick(base, PERSONAL));
    // the layer has nothing above it: no dot, no key
    expect(base.queryByText(words.permissions.differsBase)).toBeNull();
  });

  it(
    'is saved when a right is taken away: the request names the layer without it, and nothing else moves',
    SLOW,
    async () => {
      const { api } = openApp(PATH, company);
      await ready();
      const base = await opened(words.setup.baseRow);
      await user.click(tick(base, ORDERS));
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const sent = api.saveStaffSetup.mock.calls[0]?.[0];
      expect(sent?.base).toEqual(
        Object.fromEntries(
          PERMISSIONS.filter(
            (id) =>
              ![
                'orders.canView',
                'payments.canEdit',
                'staff.canSeePersonal',
                'deliveries.canArrange',
              ].includes(id),
          ).map((id) => [id, true]),
        ),
      );
      expect(sent?.departments).toEqual([]);
      expect(sent?.extra).toEqual({});
      expect((await api.getStaffSetup()).setup.base).toEqual(sent?.base);
    },
  );

  it('names the layer in the save bar when it is what changed, and the undo gives it back', async () => {
    openApp(PATH, company);
    await ready();
    const base = await opened(words.setup.baseRow);
    await user.click(tick(base, ORDERS));
    expect(screen.getByText(new RegExp(words.setup.base))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect(tick(await opened(words.setup.baseRow), ORDERS).checked).toBe(true);
  });

  it(
    'reads a department against what stands unsaved in the layer, a dot where it differs, and nothing stored when pressed back',
    SLOW,
    async () => {
      const { api } = openApp(PATH, company);
      await ready();
      await user.click(screen.getByRole('button', { name: words.setup.add }));
      await user.type(
        within(screen.getByRole('group', { name: edit(words.setup.newDepartment) })).getByRole(
          'textbox',
          { name: /^Tên/ },
        ),
        'Kho',
      );

      // the layer, unsaved: orders refused. The department follows it: unticked, no dot.
      await user.click(tick(await opened(words.setup.baseRow), ORDERS));
      let kho = await opened('Kho');
      expect(tick(kho, ORDERS).checked).toBe(false);
      expect(dotted(tick(kho, ORDERS))).toBeNull();
      expect(tick(kho, CUSTOMERS).checked).toBe(true);
      // the department ticks orders: it differs from the layer as it stands unsaved, where the stored layer would give it
      await user.click(tick(kho, ORDERS));
      expect(tick(kho, ORDERS).checked).toBe(true);
      expect(dotted(tick(kho, ORDERS))).toBe(words.permissions.differsBase);
      // and takes customers away
      await user.click(tick(kho, CUSTOMERS));
      expect(tick(kho, CUSTOMERS).checked).toBe(false);
      expect(dotted(tick(kho, CUSTOMERS))).toBe(words.permissions.differsBase);
      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const sent = api.saveStaffSetup.mock.calls[0]?.[0];
      expect(sent?.departments[0]?.permissions).toEqual({
        'orders.canView': true,
        'customers.canView': false,
      });
      expect(sent?.base).not.toHaveProperty('orders.canView');
      expect((await api.getStaffSetup()).setup.departments[0]?.permissions).toEqual({
        'orders.canView': true,
        'customers.canView': false,
      });

      // pressed back to what the layer gives, nothing is stored of it
      kho = await opened('Kho');
      expect(dotted(tick(kho, CUSTOMERS))).toBe(words.permissions.differsBase);
      await user.click(tick(kho, CUSTOMERS));
      expect(tick(kho, CUSTOMERS).checked).toBe(true);
      expect(dotted(tick(kho, CUSTOMERS))).toBeNull();
      await user.click(save());
      await waitFor(() => expect(api.saveStaffSetup).toHaveBeenCalledTimes(2));
      expect(api.saveStaffSetup.mock.calls[1]?.[0].departments[0]?.permissions).toEqual({
        'orders.canView': true,
      });
    },
  );

  it('follows the layer a department does not name, and gives a new department every right the layer gives', async () => {
    openApp(PATH, company);
    await ready();
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    const fresh = within(screen.getByRole('group', { name: edit(words.setup.newDepartment) }));
    const off = unticked(fresh.getAllByRole<HTMLInputElement>('checkbox'));
    expect(off).toHaveLength(5);
    expect(off).toContain(tick(fresh, ARRANGE));
    expect(off).toContain(tick(fresh, PAYMENTS));
    expect(off).toContain(tick(fresh, PERSONAL));
    await user.click(tick(await opened(words.setup.baseRow), STAFF));
    expect(tick(await opened(words.setup.newDepartment), STAFF).checked).toBe(false);
    await user.click(tick(await opened(words.setup.baseRow), STAFF));
    expect(tick(await opened(words.setup.newDepartment), STAFF).checked).toBe(true);
  });

  it('reads a position against the layer where there is no department, and against the departments where there are', async () => {
    openApp(PATH, company);
    await ready();
    await user.click(screen.getByRole('button', { name: words.setup.addPosition }));
    const position = within(screen.getByRole('group', { name: edit(words.setup.newPosition) }));
    expect(tick(position, ORDERS).checked).toBe(true);
    await user.click(tick(position, ORDERS));
    expect(tick(position, ORDERS).checked).toBe(false);
    expect(dotted(tick(position, ORDERS))).toBe(words.permissions.differsBase);
    // no department, so no "depends on the department" in the key
    expect(position.queryByText(words.permissions.dependsDepartment)).toBeNull();

    // a department that refuses orders: the level above the position is now the departments
    await user.click(screen.getByRole('button', { name: words.setup.add }));
    await user.click(
      tick(within(screen.getByRole('group', { name: edit(words.setup.newDepartment) })), ORDERS),
    );
    const again = await opened(words.setup.newPosition);
    expect(tick(again, ORDERS).checked).toBe(false);
    // the department refuses it too, so the position's own refusal no longer differs from the level above
    expect(dotted(tick(again, ORDERS))).toBeNull();
    expect(dotted(tick(again, CUSTOMERS))).toBeNull();
    expect(again.getByText(words.permissions.dependsDepartment)).toBeTruthy();
  });
});

describe('Settings › Staff, where the company holds no layer (every company that exists)', () => {
  it(
    'draws no section for it, and a department is saved with only what it allows, no layer sent',
    SLOW,
    async () => {
      const { api } = openApp(PATH, { language: 'vi' });
      await screen.findByRole('heading', { level: 2, name: words.settings.group.staff.name });
      await screen.findByRole('button', { name: edit('Kho') });
      expect(screen.queryByText(words.setup.base)).toBeNull();
      expect(screen.queryByText(words.setup.baseRow)).toBeNull();

      const kho = await opened('Kho');
      expect(kho.queryByText(words.permissions.differsBase)).toBeNull();
      expect(kho.queryByText(words.permissions.differsDepartment)).toBeNull();
      await user.click(tick(kho, ORDERS));
      await user.click(save());
      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();

      const sent = api.saveStaffSetup.mock.calls[0]?.[0];
      expect(sent).not.toHaveProperty('base');
      const khoSent = sent?.departments.find((unit) => unit.name === 'Kho');
      // only the rights it allows, never a refusal
      expect(Object.values(khoSent?.permissions ?? {}).every((on) => on === true)).toBe(true);
      expect((await api.getStaffSetup()).setup.base).toBeUndefined();
    },
  );
});

describe('The form on credo’s page of a client', () => {
  const setup: StaffSetup = {
    ...DEMO_STAFF_SETUP,
    base: Object.fromEntries(PERMISSIONS.map((id) => [id, true])),
  };
  const form = (over: Partial<StaffSetup>, onSave = saved(), whole?: StaffSetup) =>
    draw(
      <StaffForm
        setup={whole ?? { ...setup, ...over }}
        countOf={() => 0}
        credoLine={false}
        saving={false}
        outcome={null}
        onSave={onSave}
        onRefused={vi.fn()}
        onReload={vi.fn()}
      />,
      'vi',
    );

  it('draws the same row and sends the layer with the departments', async () => {
    const onSave = saved();
    form({}, onSave);
    const base = await opened(words.setup.baseRow);
    await user.click(tick(base, ORDERS));
    fireEvent.submit(save().closest('form') as HTMLFormElement);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0].base).not.toHaveProperty('orders.canView');
    expect(onSave.mock.calls[0]?.[0].base).toHaveProperty('customers.canView', true);
  });

  it('sends no layer for a company that holds none, and draws no row for it', async () => {
    const onSave = saved();
    const { base: _held, ...old } = setup;
    form(old, onSave, old);
    expect(screen.queryByText(words.setup.base)).toBeNull();
    await user.click(await screen.findByRole('button', { name: edit('Kho') }));
    await user.click(tick(within(screen.getByRole('group', { name: edit('Kho') })), ORDERS));
    fireEvent.submit(save().closest('form') as HTMLFormElement);
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty('base');
  });
});
