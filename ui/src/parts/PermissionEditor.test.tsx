import { PERMISSIONS, type PermissionLayer } from '@credo/shared';
import { screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { departmentsGive } from '../rightsParent';
import { PermissionEditor, withoutRights } from './PermissionEditor';
import { RIGHT_TICKS, RIGHTS_BOXES } from '../../tests/rights';

const words = DICTIONARIES.vi.permissions;

const editor = (props: Partial<Parameters<typeof PermissionEditor>[0]> = {}) => {
  const onChange = vi.fn();
  draw(
    <PermissionEditor kind="department" label="Kho" layer={{}} onChange={onChange} {...props} />,
    'vi',
  );
  return onChange;
};

const tick = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const dots = () => document.querySelectorAll('[data-dotted]');

/** A person's tab as the page draws it: a layer kept in state and pressed. */
function Kept({ below, start }: { below: PermissionLayer[]; start: PermissionLayer }) {
  const [layer, setLayer] = useState(start);
  return (
    <>
      <PermissionEditor
        kind="person"
        label="Person"
        layer={layer}
        parent={(id) => departmentsGive(below, id)}
        onChange={setLayer}
      />
      <output>{JSON.stringify(layer)}</output>
    </>
  );
}

const whole = (area: keyof typeof words.area) =>
  tick(words.all.replace('{{area}}', words.area[area]));

describe('PermissionEditor’s tick for a whole box', () => {
  it('ticks the whole box of a department in one change of the layer, leaving the other boxes alone', async () => {
    const onChange = editor({ layer: { 'orders.canView': true } });

    await userEvent.click(whole('staff'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({
      'orders.canView': true,
      'staff.canView': true,
      'staff.canCreate': true,
      'staff.canEdit': true,
      'staff.canDelete': true,
      'staff.canSeePersonal': true,
    });
  });

  it('shows the tick of a box ticked, and a press clears it', async () => {
    const all = Object.fromEntries(
      ['canView', 'canCreate', 'canEdit', 'canDelete', 'canSeePersonal'].map((one) => [
        `staff.${one}`,
        true,
      ]),
    );
    const onChange = editor({ layer: { ...all, 'orders.canView': true } });

    expect(whole('staff').checked).toBe(true);
    expect(whole('orders').indeterminate).toBe(true);
    await userEvent.click(whole('staff'));
    expect(onChange).toHaveBeenLastCalledWith({ 'orders.canView': true });
  });

  it('has none for the box of one right, and is disabled while it only reads', () => {
    editor({ reading: true });

    expect(
      screen.queryByRole('checkbox', { name: new RegExp(`^${words.area.settings}: `) }),
    ).toBeNull();
    expect(whole('staff').disabled).toBe(true);
    expect(screen.getByRole('heading', { level: 4, name: words.area.settings })).toBeTruthy();
  });

  it('comes round in three presses on a position whose departments differ, the layer equal to the one read', async () => {
    const below: PermissionLayer[] = [{ 'staff.canView': true }, {}];
    render3(below);
    const start = () => document.querySelector('output')?.textContent;
    const read = start();
    for (let press = 1; press <= 3; press += 1) {
      await userEvent.click(whole('staff'));
      if (press < 3) expect(start()).not.toBe(read);
    }
    expect(start()).toBe(read);
  });
});

function render3(below: PermissionLayer[]) {
  function Position() {
    const [layer, setLayer] = useState<PermissionLayer>({});
    return (
      <>
        <PermissionEditor
          kind="position"
          label="Vị trí"
          layer={layer}
          parent={(id) => departmentsGive(below, id)}
          onChange={setLayer}
        />
        <output>{JSON.stringify(layer)}</output>
      </>
    );
  }
  draw(<Position />, 'vi');
}

describe('PermissionEditor', () => {
  it('draws every right of the catalogue once, in boxes, at every width', () => {
    for (const width of ['wide', 'rows', 'phone'] as const) {
      atWidth(width);
      const { unmount } = draw(
        <PermissionEditor kind="department" label="Kho" layer={{}} onChange={vi.fn()} />,
        'vi',
      );
      // every right, and the tick before each box of more than one right
      expect(screen.getAllByRole('checkbox')).toHaveLength(RIGHT_TICKS);
      for (const id of PERMISSIONS) {
        expect(
          screen.getAllByRole('checkbox', { name: words[id.replace('.', '_') as 'staff_canView'] }),
        ).toHaveLength(1);
      }
      // the editor's own group and a group a box
      expect(screen.getAllByRole('group')).toHaveLength(RIGHTS_BOXES.length + 1);
      unmount();
    }
  });

  it('a department ticks what it allows, no dot and no key line, and a press ticks and clears', async () => {
    const onChange = editor({ layer: { 'staff.canView': true } });

    expect(tick(words.staff_canView).checked).toBe(true);
    expect(tick(words.staff_canCreate).checked).toBe(false);
    expect(dots()).toHaveLength(0);
    expect(screen.queryByText(words.differsDepartment)).toBeNull();
    await userEvent.click(tick(words.staff_canCreate));
    expect(onChange).toHaveBeenLastCalledWith({ 'staff.canView': true, 'staff.canCreate': true });
    await userEvent.click(tick(words.staff_canView));
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('a position reads its parent from its departments: a dash where they differ, a dot where it sets another value', async () => {
    const departments: PermissionLayer[] = [
      { 'staff.canView': true, 'staff.canCreate': true },
      { 'staff.canView': true },
    ];
    const onChange = editor({
      kind: 'position',
      layer: { 'staff.canEdit': true, 'staff.canView': false },
      parent: (id) => departmentsGive(departments, id),
    });

    expect(tick(words.staff_canView).checked).toBe(false);
    expect(tick(words.staff_canCreate).indeterminate).toBe(true);
    expect(tick(words.staff_canEdit).checked).toBe(true);
    expect(dots()).toHaveLength(2);
    expect(screen.getByText(words.dependsDepartment)).toBeTruthy();
    expect(screen.getAllByText(words.differsDepartment).length).toBeGreaterThan(0);
    // pressing a right back to what the departments give stores nothing
    await userEvent.click(tick(words.staff_canView));
    expect(onChange).toHaveBeenLastCalledWith({ 'staff.canEdit': true });
    await userEvent.click(tick(words.staff_canCreate));
    expect(onChange).toHaveBeenLastCalledWith({
      'staff.canEdit': true,
      'staff.canView': false,
      'staff.canCreate': true,
    });
  });

  it('a position with no department at all has every right refused to begin with', () => {
    editor({ kind: 'position', parent: (id) => departmentsGive([], id) });

    expect(screen.getAllByRole('checkbox').every((one) => !(one as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(dots()).toHaveLength(0);
  });

  it('a person’s key line says the dot differs from the department and the position, and no dash is explained', () => {
    draw(<Kept below={[{ 'staff.canView': true }]} start={{ 'staff.canView': false }} />, 'vi');

    expect(screen.getAllByText(words.differsPerson).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.dependsDepartment)).toBeNull();
    expect(dots()).toHaveLength(1);
  });

  it('a right pressed and pressed back leaves the layer with the rights it had, and a stored value equal to the parent’s shows no dot', async () => {
    draw(<Kept below={[{ 'staff.canView': true }]} start={{ 'staff.canView': true }} />, 'vi');

    expect(dots()).toHaveLength(0);
    expect(tick(words.staff_canView).checked).toBe(true);
    await userEvent.click(tick(words.staff_canView));
    expect(screen.getByRole('status').textContent).toBe('{"staff.canView":false}');
    expect(dots()).toHaveLength(1);
    await userEvent.click(tick(words.staff_canView));
    expect(screen.getByRole('status').textContent).toBe('{}');
    expect(dots()).toHaveLength(0);
    expect(tick(words.staff_canView).checked).toBe(true);
  });

  it('says what a right granted while the one it needs is refused needs, from what each right comes to', () => {
    const need = words.needs
      .replace('{{rights}}', words.act.create)
      .replace('{{what}}', `“${words.act.view}”`);
    const { unmount } = draw(
      <PermissionEditor
        kind="person"
        label="Person"
        layer={{ 'customers.canCreate': true }}
        parent={() => false}
        onChange={vi.fn()}
      />,
      'vi',
    );
    expect(screen.getByText(need)).toBeTruthy();
    unmount();
    // the department gives the view right, so the person’s add right needs nothing more
    draw(
      <PermissionEditor
        kind="person"
        label="Person"
        layer={{ 'customers.canCreate': true }}
        parent={(id) => id === 'customers.canView'}
        onChange={vi.fn()}
      />,
      'vi',
    );
    expect(screen.queryByText(need)).toBeNull();
  });

  it('says nothing about a need where the parent depends on the department', () => {
    editor({
      kind: 'position',
      layer: { 'customers.canCreate': true },
      parent: () => 'depends',
    });

    expect(screen.queryByText(/Yêu cầu quyền/)).toBeNull();
  });

  it('draws the ticks disabled while it only reads', () => {
    editor({ kind: 'person', parent: () => true, reading: true });

    expect(screen.getAllByRole<HTMLInputElement>('checkbox').every((one) => one.disabled)).toBe(
      true,
    );
  });

  it('a department over the company’s layer shows its tick and a dot where it differs, in the layer’s words; with no level above it stays plain', async () => {
    const onChange = editor({
      layer: { 'staff.canView': false },
      parent: () => true,
      againstBase: true,
    });

    expect(tick(words.staff_canView).checked).toBe(false);
    expect(tick(words.staff_canCreate).checked).toBe(true);
    expect(dots()).toHaveLength(1);
    expect(screen.getAllByText(words.differsBase).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.dependsDepartment)).toBeNull();
    // pressed back to what the layer gives: nothing stored
    await userEvent.click(tick(words.staff_canView));
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it('draws no key while no right carries a dot, and a position’s dash keeps its own', () => {
    editor({ kind: 'person', parent: () => true });
    expect(screen.queryByText(words.differsPerson)).toBeNull();
    cleanup();

    editor({ kind: 'position', parent: () => true });
    expect(screen.getByText(words.dependsDepartment)).toBeTruthy();
    expect(screen.queryByText(words.differsDepartment)).toBeNull();
  });

  it('a position with no department says so in the layer’s words and has no key for the dash', () => {
    editor({
      kind: 'position',
      parent: () => true,
      againstBase: true,
      layer: { 'staff.canView': false },
    });
    expect(screen.getAllByText(words.differsBase).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.dependsDepartment)).toBeNull();
  });
});

describe('the rights a company has nothing to act on', () => {
  it('offers the arranging of a day only to a company that has its shop’s place', () => {
    const offered = (company: { shop?: unknown }) => {
      editor({ without: withoutRights(company) });
      const found = screen.queryByRole('checkbox', {
        name: words.deliveries_canArrange,
      });
      cleanup();
      return found !== null;
    };
    expect(offered({})).toBe(false);
    expect(offered({ shop: { lat: 10, lng: 106 } })).toBe(true);
  });
});
