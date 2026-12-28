import { screen } from '@testing-library/react';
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
