import { PERMISSIONS, type PermissionLayer } from '@credo/shared';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { createI18n, DICTIONARIES } from '../i18n';
import { rightsTable } from '../permissionLabels';
import { PermissionEditor } from './PermissionEditor';

const words = DICTIONARIES.en;

const each = (props: Partial<Parameters<typeof PermissionEditor>[0]> = {}) => {
  const onChange = vi.fn();
  draw(
    <PermissionEditor
      mode="each"
      label="Person"
      layer={{}}
      below={[{}]}
      onChange={onChange}
      {...props}
    />,
  );
  return onChange;
};

describe('PermissionEditor', () => {
  it('given an area draws the choices of that area alone, with no heading over them', () => {
    each({ area: 'staff' });

    const names = screen
      .getAllByRole('radiogroup')
      .map((group) => group.getAttribute('aria-label') ?? group.getAttribute('aria-labelledby'));
    expect(names.length).toBeGreaterThan(0);
    expect(
      screen.getByRole('radiogroup', { name: `Person: ${words.permissions.staff_canView}` }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('radiogroup', { name: `Person: ${words.permissions.orders_canView}` }),
    ).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('in allow mode draws a tick for each permission, ticked where the layer allows it, and puts a tick into the layer', async () => {
    const onChange = vi.fn();
    draw(
      <PermissionEditor
        mode="allow"
        label="Department"
        layer={{ 'staff.canView': true }}
        onChange={onChange}
      />,
    );

    const boxes = screen.getAllByRole('checkbox');
    expect(boxes[0]).toHaveProperty('checked', true);
    expect(boxes[1]).toHaveProperty('checked', false);
    await userEvent.click(boxes[1]);
    expect(onChange).toHaveBeenCalledWith({ 'staff.canView': true, 'staff.canCreate': true });
  });

  it('in each mode says what leaving a permission alone gives, and a choice of one line is put into the layer, inherit taking it out', async () => {
    const onChange = each({
      below: [{ 'staff.canView': true }],
      layer: { 'staff.canEdit': false },
    });

    expect(
      screen.getAllByText(`${words.permissions.inherit}: ${words.permissions.allowed}`),
    ).toHaveLength(1);
    expect(
      screen.getAllByText(`${words.permissions.inherit}: ${words.permissions.refused}`).length,
    ).toBeGreaterThan(0);
    const edit = screen.getByRole('radiogroup', {
      name: `Person: ${words.permissions.staff_canEdit}`,
    });
    await userEvent.click(within(edit).getByText(words.permissions.follow));
    expect(onChange).toHaveBeenLastCalledWith({});
    const view = screen.getByRole('radiogroup', {
      name: `Person: ${words.permissions.staff_canView}`,
    });
    await userEvent.click(within(view).getByText(words.permissions.refuse));
    expect(onChange).toHaveBeenLastCalledWith({ 'staff.canEdit': false, 'staff.canView': false });
    await userEvent.click(within(view).getByText(words.permissions.allow));
    expect(onChange).toHaveBeenLastCalledWith({ 'staff.canEdit': false, 'staff.canView': true });
    expect(screen.getAllByText(words.permissions.custom)).toHaveLength(1);
  });

  it('with the sources known, tells each permission’s result in a tag, the person’s own marked Custom', () => {
    each({
      layer: { 'staff.canView': true, 'staff.canEdit': false },
      from: { department: null, position: null },
    });

    expect(screen.getAllByText(words.permissions.allowed)).toHaveLength(1);
    expect(screen.getAllByText(words.permissions.notAllowed)).toHaveLength(PERMISSIONS.length - 1);
    expect(screen.getAllByText(words.permissions.custom)).toHaveLength(2);
    expect(screen.queryByText(words.permissions.inherit, { exact: false })).toBeNull();
  });

  it('reading draws each permission’s name, state and source and no choice', () => {
    each({
      layer: { 'staff.canView': true },
      from: { department: { name: 'Office', layer: { 'staff.canEdit': true } }, position: null },
      reading: true,
    });

    expect(screen.getAllByText(words.permissions.allowed).length).toBeGreaterThan(0);
    expect(screen.getByText(/Office/)).toBeTruthy();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('says that a permission granted while the one it needs is refused needs it, in both modes', () => {
    each({ layer: { 'staff.canEdit': true, 'staff.canView': false } });

    expect(
      screen.getByText(
        words.permissions.needs.replace('{{what}}', words.permissions.staff_canView),
      ),
    ).toBeTruthy();
  });

  it('says where each value comes from when it is given the department and the position: this person, the position, the department, or no one', () => {
    const layer: PermissionLayer = { 'orders.canEdit': true };
    each({
      layer,
      below: [{ 'staff.canView': true }, { 'staff.canCreate': true }],
      from: {
        department: { name: 'Office', layer: { 'staff.canView': true } },
        position: { name: 'Manager', layer: { 'staff.canCreate': true } },
      },
    });

    const line = (id: string) =>
      // the control's column, then the row holding the label beside it
      screen.getByRole('radiogroup', { name: `Person: ${id}` }).closest('div[class*="control"]')!
        .parentElement!.textContent;
    expect(line(words.permissions.staff_canView)).toContain(words.permissions.allowed);
    expect(line(words.permissions.staff_canView)).toContain(
      words.permissions.fromDepartment.replace('{{name}}', 'Office'),
    );
    expect(line(words.permissions.staff_canCreate)).toContain(
      words.permissions.fromPosition.replace('{{name}}', 'Manager'),
    );
    expect(line(words.permissions.orders_canEdit)).toContain(words.permissions.fromPerson);
    expect(line(words.permissions.staff_canEdit)).toContain(
      `${words.permissions.notAllowed}${words.permissions.fromNone}`,
    );
  });

  it('with no department and no position, a value no layer gives comes from no one', () => {
    each({ from: { department: null, position: null } });

    expect(screen.getAllByText(words.permissions.fromNone).length).toBeGreaterThan(0);
    expect(screen.getAllByText(words.permissions.notAllowed).length).toBeGreaterThan(0);
  });

  it('a person’s form draws a heading over the staff’s and the settings’ lists, and the four records as one table under their own heading, the driver’s right one line under it', () => {
    each({
      grouped: true,
      from: { department: null, position: null },
    });

    const headings = screen
      .getAllByRole('heading', { level: 4 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      words.permissions.area.staff,
      words.permissions.area.settings,
      words.permissions.records,
    ]);
    const staff = screen.getByRole('heading', {
      name: words.permissions.area.staff,
    }).parentElement!;
    expect(within(staff).getAllByRole('radiogroup')).toHaveLength(5);
    expect(screen.getAllByRole('radiogroup')).toHaveLength(PERMISSIONS.length);
    const grid = screen.getByRole('table');
    expect(within(grid).getAllByRole('radiogroup')).toHaveLength(
      rightsTable(createI18n('vi').getFixedT('vi'), () => false)
        .rows.flatMap((row) => row.cells)
        .filter(Boolean).length,
    );
    expect(
      within(grid).queryByRole('radiogroup', {
        name: `Person: ${words.permissions.deliveries_canDeliver}`,
      }),
    ).toBeNull();
    expect(
      screen
        .getByRole('radiogroup', { name: `Person: ${words.permissions.deliveries_canDeliver}` })
        .compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  it('a position’s form draws the staff’s and the customers’ rights as two boxes, the table holding the other three records, every right once', () => {
    each({ grouped: true, area: undefined });

    const headings = screen
      .getAllByRole('heading', { level: 4 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      words.permissions.area.staff,
      words.permissions.area.customers,
      words.permissions.area.settings,
      words.permissions.records,
    ]);
    // every right is one choice, none twice, none missing
    const names = screen
      .getAllByRole('radiogroup')
      .map((group) => group.getAttribute('aria-label'));
    expect(names.toSorted()).toEqual(
      PERMISSIONS.map(
        (id) => `Person: ${words.permissions[id.replace('.', '_') as 'staff_canView']}`,
      ).toSorted(),
    );
    const grid = screen.getByRole('table');
    expect(
      within(grid)
        .getAllByRole('rowheader')
        .map((head) => head.textContent),
    ).toEqual([
      words.permissions.area.products,
      words.permissions.area.orders,
      words.permissions.area.deliveries,
    ]);
    expect(
      within(screen.getByRole('group', { name: words.permissions.area.customers })).getAllByRole(
        'radiogroup',
      ),
    ).toHaveLength(4);
    // the legend is said once, above the first box
    expect(screen.getAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(1);
  });

  it('a department’s form draws the same two boxes as ticks and the table of three records under them, every right once', () => {
    draw(
      <PermissionEditor mode="allow" grouped label="Department" layer={{}} onChange={vi.fn()} />,
    );

    const boxes = [words.permissions.area.staff, words.permissions.area.customers].map((name) =>
      screen.getByRole('group', { name }),
    );
    expect(boxes.map((one) => within(one).getAllByRole('checkbox').length)).toEqual([5, 4]);
    expect(screen.getAllByRole('checkbox')).toHaveLength(PERMISSIONS.length);
    expect(
      within(screen.getByRole('table')).queryByRole('checkbox', {
        name: words.permissions.customers_canView,
      }),
    ).toBeNull();
  });

  it('a tick in a box puts that one right into the department’s layer, and a right granted without the one it needs says so at the box’s foot', async () => {
    const onChange = vi.fn();
    draw(
      <PermissionEditor
        mode="allow"
        grouped
        label="Department"
        layer={{ 'customers.canCreate': true, 'customers.canView': false }}
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole('checkbox', { name: words.permissions.staff_canEdit }));
    expect(onChange).toHaveBeenLastCalledWith({
      'customers.canCreate': true,
      'customers.canView': false,
      'staff.canEdit': true,
    });
    expect(
      screen.getByText(
        `${words.permissions.act.create}: ${words.permissions.needs.replace('{{what}}', words.permissions.customers_canView)}`,
      ),
    ).toBeTruthy();
  });

  it('at a tablet’s width a position’s boxes show the choices as words and the legend is not drawn', () => {
    atWidth('rows');
    each({ grouped: true, area: undefined });

    expect(
      screen
        .getByRole('radiogroup', { name: `Person: ${words.permissions.customers_canView}` })
        .querySelectorAll('svg'),
    ).toHaveLength(0);
    expect(screen.queryAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(0);
    // the nine rights of the boxes, the settings' and the driver's; the three records are folded rows
    expect(screen.getAllByRole('radiogroup')).toHaveLength(11);
  });

  it('a department’s table is ticks, and a tick puts that one right into the layer', async () => {
    const onChange = vi.fn();
    draw(
      <PermissionEditor
        mode="allow"
        grouped
        label="Department"
        layer={{ 'orders.canView': true }}
        onChange={onChange}
      />,
    );

    const grid = within(screen.getByRole('table'));
    expect(grid.getByRole('checkbox', { name: words.permissions.orders_canView })).toHaveProperty(
      'checked',
      true,
    );
    await userEvent.click(grid.getByRole('checkbox', { name: words.permissions.orders_canDelete }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      'orders.canView': true,
      'orders.canDelete': true,
    });
    await userEvent.click(grid.getByRole('checkbox', { name: words.permissions.orders_canView }));
    expect(onChange).toHaveBeenLastCalledWith({ 'orders.canView': false });
  });

  it('a person’s table says in each cell what it comes to and where it comes from', async () => {
    const onChange = each({
      grouped: true,
      layer: { 'customers.canView': true },
      below: [{ 'orders.canView': true }],
      from: { department: { name: 'Office', layer: { 'orders.canView': true } }, position: null },
    });

    const cell = (id: string) =>
      screen.getByRole('radiogroup', { name: `Person: ${id}` }).closest('td')!;
    expect(cell(words.permissions.orders_canView).textContent).toContain(words.permissions.allowed);
    expect(cell(words.permissions.orders_canView).textContent).toContain(
      words.permissions.fromDepartment.replace('{{name}}', 'Office'),
    );
    expect(cell(words.permissions.customers_canView).textContent).toContain(
      words.permissions.fromPerson,
    );
    expect(cell(words.permissions.products_canView).textContent).toContain(
      words.permissions.notAllowed + words.permissions.fromNone,
    );
    await userEvent.click(
      within(cell(words.permissions.products_canView)).getByText(words.permissions.allow),
    );
    expect(onChange).toHaveBeenLastCalledWith({
      'customers.canView': true,
      'products.canView': true,
    });
  });

  it('on a phone the four records are folded rows, each with how many of its rights are allowed', () => {
    atWidth('phone');
    draw(
      <PermissionEditor
        mode="allow"
        grouped
        label="Department"
        layer={{ 'orders.canView': true }}
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole('table')).toBeNull();
    expect(
      screen.getByRole('button', { name: words.permissions.area.orders }).textContent,
    ).toContain('1/4');
    // the driver's right stays one line under the folds
    expect(
      screen.getByRole('checkbox', { name: words.permissions.deliveries_canDeliver }),
    ).toBeTruthy();
  });

  it('at a tablet’s width a position’s four records are folded rows and a department’s a table', () => {
    atWidth('rows');
    const { unmount } = draw(
      <PermissionEditor mode="each" grouped label="Position" layer={{}} onChange={vi.fn()} />,
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('button', { name: words.permissions.area.orders })).toBeTruthy();
    unmount();
    draw(
      <PermissionEditor mode="allow" grouped label="Department" layer={{}} onChange={vi.fn()} />,
    );
    expect(screen.getByRole('table', { name: words.permissions.records })).toBeTruthy();
  });

  it('a position’s choice follows the department alone, and a person’s follows the department and the position', () => {
    const { unmount } = draw(
      <PermissionEditor mode="each" label="Position" layer={{}} onChange={vi.fn()} />,
    );
    expect(screen.getAllByText(words.permissions.followDepartment).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.permissions.follow)).toBeNull();
    unmount();
    each();
    expect(screen.getAllByText(words.permissions.follow).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.permissions.followDepartment)).toBeNull();
  });

  it('draws no heading and no source when given neither, as Settings draws it', () => {
    each();

    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(screen.queryByText(words.permissions.fromNone, { exact: false })).toBeNull();
  });

  it('on a phone each right’s choice is three icons named by their words, and the legend is said once above the list', () => {
    atWidth('phone');
    each();

    const first = screen.getByRole('radiogroup', {
      name: `Person: ${words.permissions.staff_canView}`,
    });
    expect(first.querySelectorAll('svg')).toHaveLength(3);
    expect(within(first).getByRole('radio', { name: words.permissions.follow })).toBeTruthy();
    // the legend is the one place the words show as text: once, not a right
    expect(screen.getAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(1);
  });

  it('on a phone a record’s tab of one area says no legend of its own, and a reading list draws no choice and no legend', () => {
    atWidth('phone');
    each({ area: 'staff' });
    expect(screen.queryAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(0);
    cleanup();
    each({ reading: true });
    expect(screen.queryAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(0);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('keeps the words’ choice and no legend on a tablet and a PC', () => {
    atWidth('rows');
    each();
    expect(
      screen
        .getByRole('radiogroup', { name: `Person: ${words.permissions.staff_canView}` })
        .querySelectorAll('svg'),
    ).toHaveLength(0);
    expect(screen.queryAllByText(words.permissions.refuse, { selector: 'p' })).toHaveLength(0);
  });
});
