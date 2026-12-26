import type { CustomField } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { OwnFieldsEditor, type OwnDraft, ownDraftsOf, ownFieldsFrom } from './OwnFieldsEditor';
import { OwnFieldInput } from './ownFields';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const SIZE: CustomField = {
  key: 'size',
  label: { vi: 'Cỡ', en: 'Size' },
  kind: 'choices',
  options: ['S', 'M', 'L'].map((value) => ({
    value,
    label: { vi: `Cỡ ${value}`, en: `Size ${value}` },
  })),
  inList: true,
};
const COLOUR: CustomField = {
  key: 'colour',
  label: { vi: 'Màu', en: 'Colour' },
  kind: 'words',
  options: [],
  inList: false,
};
const firstBox = <T extends HTMLElement = HTMLElement>(name: string) =>
  screen.getAllByLabelText(name)[0] as T;
const pills = () =>
  [...document.querySelectorAll('.mantine-Pill-label')].map((pill) => pill.textContent);
const box = (
  field: CustomField,
  value: string,
  more: Partial<Parameters<typeof OwnFieldInput>[0]> = {},
) => {
  const onChange = vi.fn();
  draw(
    <OwnFieldInput
      field={field}
      value={value}
      refused={false}
      readOnly={false}
      onChange={onChange}
      {...more}
    />,
  );
  return onChange;
};

describe('a list of choices in a form', () => {
  it('shows the chosen options by name, and picking another writes the values joined by ", "', async () => {
    const onChange = box(SIZE, 'S, M');
    expect(pills()).toEqual(['Size S', 'Size M']);
    await user.click(firstBox('Size'));
    await user.click(await screen.findByRole('option', { name: 'Size L' }));
    expect(onChange).toHaveBeenCalledWith('S, M, L');
  });

  it('keeps a value whose option was removed, listed as itself', async () => {
    const onChange = box(SIZE, 'S, XXL');
    expect(pills()).toEqual(['Size S', 'XXL']);
    await user.click(firstBox('Size'));
    await user.click(await screen.findByRole('option', { name: 'Size M' }));
    expect(onChange).toHaveBeenCalledWith('S, XXL, M');
  });

  it('says why a value was refused', () => {
    box(SIZE, 'S', { refused: true, newer: 'M, L' });
    expect(screen.getByText(words.fields.invalidChoices)).toBeTruthy();
    expect(screen.getByText('M, L')).toBeTruthy();
  });
});

describe('a list of typed words in a form', () => {
  it('keeps each word typed as a tag, and writes them joined by ", "', async () => {
    const onChange = box(COLOUR, 'Trắng, Đen');
    expect(pills()).toEqual(['Trắng', 'Đen']);
    await user.type(firstBox('Colour'), 'Xám{Enter}');
    expect(onChange).toHaveBeenCalledWith('Trắng, Đen, Xám');
  });

  it('is read only where the form is', () => {
    box(COLOUR, 'Trắng', { readOnly: true });
    expect(firstBox<HTMLInputElement>('Colour').readOnly).toBe(true);
  });
});

describe('the editor of own fields offers its kinds', () => {
  const Editor = ({
    kinds,
    fixed = false,
  }: {
    kinds?: readonly CustomField['kind'][];
    fixed?: boolean;
  }) => {
    // rows not saved yet, whose kind may still be picked
    const [fields, setFields] = useState<OwnDraft[]>(() =>
      ownDraftsOf([SIZE, COLOUR]).map((draft) => ({ ...draft, fixed })),
    );
    return (
      <OwnFieldsEditor
        fields={fields}
        onChange={setFields}
        nextKey={() => 100}
        open="own:0"
        onOpen={() => undefined}
        kinds={kinds}
      />
    );
  };

  it('six kinds on a list, with the options of a list of choices and none for typed words', async () => {
    draw(<Editor />);
    expect(screen.getAllByText(words.setup.ownKindChoices).length).toBeGreaterThan(0);
    expect(screen.getAllByText(words.setup.ownKindWords).length).toBeGreaterThan(0);
    expect(screen.getByRole('group', { name: `${words.setup.ownOptions}: size` })).toBeTruthy();
    await user.click(firstBox(words.setup.ownKind));
    expect(screen.getAllByRole('option')).toHaveLength(6);
  });

  it('a saved field keeps its kind, as it keeps its code', () => {
    draw(<Editor fixed />);
    expect(firstBox<HTMLInputElement>(words.setup.ownKind).disabled).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>(/^Field code/).disabled).toBe(true);
  });

  it('four kinds where the staff is', async () => {
    draw(<Editor kinds={['text', 'number', 'date', 'choice']} />);
    await user.click(firstBox(words.setup.ownKind));
    expect(screen.getAllByRole('option')).toHaveLength(4);
  });

  it('saves a list of choices with new options’ values made as for a choice, and words with none', () => {
    const drafts = ownDraftsOf([SIZE, COLOUR]);
    drafts[0] = {
      ...drafts[0],
      options: [...drafts[0].options, { key: 50, value: '', vi: 'Cỡ XL', en: 'XL' }],
    };
    const result = ownFieldsFrom(drafts);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data[0].options.map((one) => one.value)).toEqual(['S', 'M', 'L', 'co-xl']);
      expect(result.data[1].options).toEqual([]);
    }
  });
});
