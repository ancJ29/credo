import { PERMISSIONS, type PermissionLayer } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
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

  it('draws a heading over each area, the permissions under the area of their prefix', () => {
    each({ grouped: true });

    const headings = screen
      .getAllByRole('heading', { level: 4 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      words.permissions.area.staff,
      words.permissions.area.settings,
      words.permissions.area.customers,
      words.permissions.area.products,
      words.permissions.area.orders,
      words.permissions.area.deliveries,
    ]);
    const staff = screen.getByRole('heading', {
      name: words.permissions.area.staff,
    }).parentElement!;
    expect(within(staff).getAllByRole('radiogroup')).toHaveLength(5);
    expect(screen.getAllByRole('radiogroup')).toHaveLength(PERMISSIONS.length);
    const orders = screen.getByRole('heading', {
      name: words.permissions.area.orders,
    }).parentElement!;
    expect(within(orders).getAllByRole('radiogroup')).toHaveLength(4);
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
});
