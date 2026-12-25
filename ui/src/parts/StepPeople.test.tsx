import type { PressList } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw as drawn } from '../../tests/render';
import { StepPeopleStates } from '../design-system/StepPeopleStates';
import { DICTIONARIES } from '../i18n';
import { StepLine, StepPeople } from './StepPeople';

const words = DICTIONARIES.en;
const who = words.flow.who;
const user = userEvent.setup({ delay: null });
const UNITS = [{ id: 'unit-1', name: 'Kho' }];
const PEOPLE = [
  { id: 'a', name: 'An Nguyen', short: 'An', department: 'unit-1', sees: true },
  { id: 'b', name: 'Binh Tran', short: 'Binh', department: null, sees: false },
];
const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
const draw = (over: Partial<Parameters<typeof StepPeople>[0]> = {}) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  drawn(
    <StepPeople
      title="Who"
      owner="Hanh"
      departments={UNITS}
      people={PEOPLE}
      list={undefined}
      record="order"
      onSave={onSave}
      onClose={onClose}
      {...over}
    />,
  );
  return { onSave, onClose };
};
const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(name) });
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const save = async () => await user.click(screen.getByRole('button', { name: words.parts.save }));

describe('the sheet of who may press a step', () => {
  it('saves today’s right for a step with no list, and closes with nothing saved', async () => {
    const { onSave, onClose } = draw();
    expect(screen.queryByRole('checkbox')).toBeNull();

    await save();
    expect(onSave).toHaveBeenCalledWith(undefined);
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('ticks a department, the owner standing first and ticked for good', async () => {
    const { onSave } = draw();
    await user.click(radio(who.departments));
    expect(box('Hanh').checked).toBe(true);
    expect(box('Hanh').disabled).toBe(true);
    expect(screen.getByText(who.nobody)).toBeTruthy();

    await user.click(box('Kho'));
    expect(screen.queryByText(who.nobody)).toBeNull();
    await save();
    expect(onSave).toHaveBeenCalledWith(list({ departments: ['unit-1'] }));
  });

  it('opens a list that names nobody on the departments, saying only the owner may press', async () => {
    const { onSave } = draw({ list: list() });
    expect(radio(who.departments).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(who.nobody)).toBeTruthy();

    await save();
    expect(onSave).toHaveBeenCalledWith(list());
  });

  it('adds a person and leaves one out by an untick, each in its fold, and keeps an id the staff no longer holds', async () => {
    // a second person of the department, so that it still names somebody
    const chi = { id: 'c', name: 'Chi Le', short: 'Chi', department: 'unit-1', sees: true };
    const { onSave } = draw({
      people: [...PEOPLE, chi],
      list: list({ departments: ['unit-1', 'gone'], people: ['left'] }),
    });

    await user.click(screen.getByRole('button', { name: who.add }));
    await user.click(await screen.findByRole('checkbox', { name: 'Binh Tran' }));
    expect(screen.getByText(who.noOrders)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: who.within }));
    expect(
      (await screen.findByRole<HTMLInputElement>('checkbox', { name: 'An Nguyen' })).checked,
    ).toBe(true);
    await user.click(box('An Nguyen'));
    expect(box('An Nguyen').checked).toBe(false);
    await save();

    expect(onSave).toHaveBeenCalledWith(
      list({ departments: ['unit-1', 'gone'], people: ['left', 'b'], without: ['a'] }),
    );
  });

  it('says who is left out on the closed fold, and takes them back by the tick', async () => {
    const { onSave } = draw({ list: list({ departments: ['unit-1'], without: ['a', 'left'] }) });
    const fold = screen.getByRole('button', { name: new RegExp(who.within) });
    expect(fold.textContent).toContain(who.without.replace('{{names}}', 'An'));

    await user.click(fold);
    await user.click(await screen.findByRole('checkbox', { name: 'An Nguyen' }));
    await save();

    expect(onSave).toHaveBeenCalledWith(list({ departments: ['unit-1'], without: ['left'] }));
  });

  it('takes a person’s own name off as they are left out, so that left out they are', async () => {
    const { onSave } = draw({ list: undefined });
    await user.click(radio(who.people));
    await user.click(box('An Nguyen'));
    await user.click(radio(who.departments));
    await user.click(box('Kho'));
    await user.click(screen.getByRole('button', { name: who.within }));
    await user.click(await screen.findByRole('checkbox', { name: 'An Nguyen' }));
    // the department's one person unticked: nobody is chosen, and the department is not saved
    expect(screen.getByText(who.nobody)).toBeTruthy();
    await save();

    expect(onSave).toHaveBeenCalledWith(list());
  });

  it('takes a person off the left out as they are named again', async () => {
    const { onSave } = draw({ departments: [], list: list({ people: ['b'], without: ['a'] }) });
    await user.click(box('An Nguyen'));
    await save();

    expect(onSave).toHaveBeenCalledWith(list({ people: ['b', 'a'] }));
  });

  it('shows a stored person both named and left out as left out', async () => {
    const { onSave } = draw({
      departments: [...UNITS, { id: 'unit-2', name: 'Xe' }],
      list: list({ departments: ['unit-1', 'unit-2'], people: ['a'], without: ['a', 'left'] }),
    });
    // another ticked department still names somebody, so nothing is said
    expect(screen.queryByText(who.nobody)).toBeNull();
    await save();

    // the emptied one goes with its people's names; one nobody belongs to yet stays
    expect(onSave).toHaveBeenCalledWith(list({ departments: ['unit-2'], without: ['left'] }));
  });

  it('one by one, names no department, and keeps them where the company has none', async () => {
    const first = draw({ list: list({ departments: ['unit-1'], without: ['a'] }) });
    await user.click(radio(who.people));
    await user.click(box('An Nguyen'));
    await save();
    expect(first.onSave).toHaveBeenCalledWith(list({ people: ['a'] }));
  });

  it('draws no choice by department where the company has none, and unticks a person', async () => {
    const { onSave } = draw({
      departments: [],
      record: 'request',
      list: list({ departments: ['gone'], people: ['a', 'b'] }),
    });
    expect(screen.queryByRole('radio', { name: new RegExp(who.departments) })).toBeNull();
    expect(screen.getByText(who.noNotes)).toBeTruthy();

    await user.click(box('An Nguyen'));
    await save();
    expect(onSave).toHaveBeenCalledWith(list({ departments: ['gone'], people: ['b'] }));
  });

  it('searches a list of more than twenty, and only then', async () => {
    const many = Array.from({ length: 21 }, (_, at) => ({
      id: `p${at}`,
      name: at === 0 ? 'Đỗ Thị Hoa' : `Person ${at}`,
      short: `P${at}`,
      department: null,
      sees: true,
    }));
    draw({ departments: [], people: many, list: list({ people: ['p1'] }) });

    await user.type(screen.getByRole('textbox', { name: who.search }), 'do thi');
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(box('Đỗ Thị Hoa')).toBeTruthy();
  });

  it('a line with nothing to choose is words; one that opens is a press', async () => {
    const onOpen = vi.fn();
    drawn(
      <>
        <StepLine who="X" />
        <StepLine who="Y" onOpen={onOpen} />
      </>,
    );
    expect(screen.queryByRole('button', { name: who.line.replace('{{who}}', 'X') })).toBeNull();
    await user.click(screen.getByRole('button', { name: who.line.replace('{{who}}', 'Y') }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('every gallery state opens and closes', async () => {
    drawn(
      <>
        {StepPeopleStates.map(({ name, node }) => (
          <section key={name}>{node}</section>
        ))}
      </>,
    );
    for (const { name } of StepPeopleStates.slice(0, -1)) {
      await user.click(screen.getByRole('button', { name }));
      await save();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await user.click(screen.getByRole('button', { name }));
      await user.click(screen.getByRole('button', { name: words.parts.cancel }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    const lines = screen.getByRole('button', {
      name: who.line.replace('{{who}}', who.everybody),
    });
    await user.click(lines);
    expect(screen.getByText(who.alsoGives)).toBeTruthy();
  }, 30_000);
});
