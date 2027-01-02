import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { type StepDraft, StepSheet } from './StepSheet';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const DRAFT: StepDraft = {
  name: { vi: 'Có hàng', en: 'Ready' },
  act: { vi: 'Soạn', en: 'Prepare' },
  hint: { vi: 'Chuyển sang Có hàng', en: 'Move to Ready' },
  colour: 'hue-5',
};
const box = (name: string) => screen.getByRole('textbox', { name });
const save = () => user.click(screen.getByRole('button', { name: words.parts.save }));
const open = (languages?: ('vi' | 'en')[]) => {
  const onSave = vi.fn();
  draw(<StepSheet draft={DRAFT} languages={languages} onSave={onSave} onClose={vi.fn()} />, 'vi');
  return onSave;
};

describe('the sheet of a step', () => {
  it('has one box for the name and one for the button where the company uses one language, and says what is typed in both', async () => {
    const onSave = open(['vi']);

    await user.clear(box(words.flow.sheet.name));
    await user.type(box(words.flow.sheet.name), 'Đã soạn');
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ word: { vi: 'Đã soạn', en: 'Đã soạn' } });
  });

  it('takes the company’s words off a button left empty, showing faint what it says then', async () => {
    const onSave = open(['vi']);
    const button = box(words.flow.sheet.button);

    await user.clear(button);
    expect(button.getAttribute('placeholder')).toBe('Chuyển sang Có hàng');
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ act: null });
  });

  it('has a box a language where the company uses both, one left empty taking the other’s words', async () => {
    const onSave = open();

    await user.clear(box(`${words.flow.sheet.name} (English)`));
    await user.type(box(`${words.flow.sheet.button} (English)`), ' now');
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      word: { vi: 'Có hàng', en: 'Có hàng' },
      act: { vi: 'Soạn', en: 'Prepare now' },
    });
  });

  it('takes the other language’s words for the reader’s own box left empty', async () => {
    const onSave = open();

    await user.clear(box(`${words.flow.sheet.name} (Tiếng Việt)`));
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ word: { vi: 'Ready', en: 'Ready' } });
  });
});

describe('the pickers of a step’s look', () => {
  const named = (name: string) => words.flow.edit.iconOf.replace('{{name}}', name);
  const pick = async (name: string, icon: string) => {
    await user.click(screen.getByRole('button', { name: named(name) }));
    await user.click(await screen.findByRole('button', { name: icon }));
  };

  it('picks an icon by its name, and takes it off with “Không có”', async () => {
    const onSave = open(['vi']);
    await pick('Có hàng', words.flow.icon.package);
    await save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ icon: 'package' });

    await pick('Có hàng', words.flow.sheet.noIcon);
    await save();
    expect(onSave).toHaveBeenLastCalledWith({});
  });

  it('saves an icon taken off, of a step and of a name in part', async () => {
    const onSave = vi.fn();
    const draft: StepDraft = {
      ...DRAFT,
      icon: 'truck',
      parted: { vi: 'Một phần', en: 'Một phần' },
      partedLook: { colour: 'info', icon: 'truck' },
    };
    draw(<StepSheet draft={draft} languages={['vi']} onSave={onSave} onClose={vi.fn()} />, 'vi');
    await pick('Có hàng', words.flow.sheet.noIcon);
    await pick('Một phần', words.flow.sheet.noIcon);
    await save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ icon: null, partedIcon: null });
  });

  it('offers no “Không có” at a step that always draws an icon', async () => {
    draw(
      <StepSheet
        draft={{ ...DRAFT, icon: 'pencil', alwaysIcon: true }}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
      'vi',
    );
    await user.click(screen.getByRole('button', { name: named('Có hàng') }));
    expect(await screen.findByRole('button', { name: words.flow.icon.truck })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.flow.sheet.noIcon })).toBeNull();
  });

  it('draws the two pickers of a name in part only while the box holds one, and saves what is picked', async () => {
    const onSave = vi.fn();
    const draft: StepDraft = {
      ...DRAFT,
      parted: { vi: '', en: '' },
      partedLook: { colour: 'info' },
    };
    draw(<StepSheet draft={draft} languages={['vi']} onSave={onSave} onClose={vi.fn()} />, 'vi');
    expect(screen.queryByRole('button', { name: named('Giao một phần') })).toBeNull();
    await user.type(box(words.flow.sheet.parted), 'Giao một phần');
    await pick('Giao một phần', words.flow.icon.truck);
    await user.click(
      screen.getByRole('button', {
        name: words.flow.edit.colourOf.replace('{{name}}', 'Giao một phần'),
      }),
    );
    await user.click(await screen.findByRole('button', { name: 'Đỏ' }));
    await save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      parted: { vi: 'Giao một phần', en: 'Giao một phần' },
      partedColour: 'danger',
      partedIcon: 'truck',
    });
  });
});

describe('the sheet of an order’s step: how it goes', () => {
  const WAYS: StepDraft = {
    ...DRAFT,
    ways: { aside: false, giveFrom: false, rest: false },
  };
  const openWays = async (draft: StepDraft = WAYS) => {
    const onSave = vi.fn();
    draw(<StepSheet draft={draft} languages={['vi']} onSave={onSave} onClose={vi.fn()} />, 'vi');
    await user.click(screen.getByRole('button', { name: words.flow.sheet.ways }));
    // the fold opens in its own time
    await screen.findByRole('checkbox', { name: words.flow.sheet.rest });
    return onSave;
  };
  const tick = (name: string) => screen.getByRole('checkbox', { name });

  it('saves only what was ticked and typed', async () => {
    const onSave = await openWays();

    await user.click(tick(words.flow.sheet.giveFrom));
    await user.click(tick(words.flow.sheet.rest));
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      giveFrom: true,
      rest: true,
    });
  });

  it('offers no give from a side step, and takes the tick off one made so', async () => {
    const onSave = await openWays({ ...WAYS, ways: { ...WAYS.ways!, giveFrom: true } });

    await user.click(tick(words.flow.sheet.aside));
    expect(screen.queryByRole('checkbox', { name: words.flow.sheet.giveFrom })).toBeNull();
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ aside: true, giveFrom: false });
  });

  it('draws the count’s tick only on a step that may carry it, and saves it', async () => {
    await openWays();
    expect(screen.queryByRole('checkbox', { name: words.flow.sheet.count })).toBeNull();
    cleanup();
    const onSave = await openWays({ ...WAYS, ways: { ...WAYS.ways!, count: false } });
    await user.click(tick(words.flow.sheet.count));
    await save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ count: true });
  });

  it('draws the count’s tick closed, saying what it needs, where the steps make no count at the step', async () => {
    await openWays({ ...WAYS, ways: { ...WAYS.ways!, count: false, countClosed: true } });

    const closed = tick(words.flow.sheet.count) as HTMLInputElement;
    expect(closed.disabled).toBe(true);
    expect(screen.getByText(words.flow.sheet.countNeeds).id).toBe(
      closed.getAttribute('aria-describedby'),
    );
  });

  it('has a box for the count’s button under the tick while it is on, and takes the company’s words off one left empty', async () => {
    const count = {
      count: true,
      countAct: { vi: 'Cân bánh', en: 'Cân bánh' },
      countHint: { vi: 'Kiểm hàng', en: 'Count' },
    };
    const onSave = await openWays({ ...WAYS, ways: { ...WAYS.ways!, ...count } });

    expect(box(words.flow.sheet.countAct).getAttribute('placeholder')).toBe('Kiểm hàng');
    await user.clear(box(words.flow.sheet.countAct));
    await save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ countAct: null });

    await user.click(tick(words.flow.sheet.count));
    expect(screen.queryByRole('textbox', { name: words.flow.sheet.countAct })).toBeNull();
  });

  it('never offers the confirm as a side step', async () => {
    await openWays({ ...DRAFT, ways: { giveFrom: false, rest: false } });
    expect(screen.queryByRole('checkbox', { name: words.flow.sheet.aside })).toBeNull();
  });

  it('asks whether the goods are taken first while their leaving is recorded, and says only what changed', async () => {
    const onSave = vi.fn();
    const draft: StepDraft = { ...DRAFT, records: true, first: false };
    draw(<StepSheet draft={draft} languages={['vi']} onSave={onSave} onClose={vi.fn()} />, 'vi');
    const recorded = () => screen.getByRole('switch', { name: words.flow.sheet.records });

    await user.click(recorded());
    expect(screen.queryByRole('checkbox', { name: words.flow.sheet.first })).toBeNull();
    await user.click(recorded());
    await user.click(tick(words.flow.sheet.first));
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ first: true });
  });

  it('takes the name of an order delivered in part off a box left empty', async () => {
    const onSave = vi.fn();
    const draft: StepDraft = { ...DRAFT, parted: { vi: 'Một phần', en: 'Một phần' } };
    draw(<StepSheet draft={draft} languages={['vi']} onSave={onSave} onClose={vi.fn()} />, 'vi');

    await user.clear(box(words.flow.sheet.parted));
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ parted: null });
  });

  it('has a box for the name of an order delivered in part, where the step asks it', async () => {
    const onSave = vi.fn();
    const draft: StepDraft = { ...DRAFT, parted: { vi: '', en: '' } };
    draw(<StepSheet draft={draft} languages={['vi']} onSave={onSave} onClose={vi.fn()} />, 'vi');

    await user.type(box(words.flow.sheet.parted), 'Giao 1 phần');
    await save();

    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      parted: { vi: 'Giao 1 phần', en: 'Giao 1 phần' },
    });
  });
});
