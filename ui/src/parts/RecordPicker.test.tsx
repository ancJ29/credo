import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { optionsOf } from '../../tests/choose';
import { pickRow, sheetOf } from '../../tests/pickSheet';
import { plain } from '../../tests/markup';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { type Pickable, RecordPicker } from './RecordPicker';

const user = userEvent.setup({ delay: null });

/** A list longer than a picker draws, in the order the form hands it. */
const RECORDS: Pickable[] = Array.from({ length: 120 }, (_, at) => {
  const code = `VT-${String(at + 1).padStart(3, '0')}`;
  return { id: `id-${at}`, name: `Hàng ${code}`, line: code, words: [code], phone: '' };
});
const ADD = 'Thêm sản phẩm';

const drawn = (add?: { bare: string; onAdd: (typed: string) => void }) => {
  draw(
    <RecordPicker
      label="Sản phẩm"
      placeholder="Chọn"
      records={RECORDS}
      value=""
      onChange={vi.fn()}
      add={add}
      noMatch="Không có"
    />,
    'vi',
  );
  return screen.getByRole('combobox', { name: 'Sản phẩm' });
};

describe('a picker over a long list', () => {
  it('draws the first 50 records in the list’s order and, always last, the row that adds', async () => {
    const options = await optionsOf(user, drawn({ bare: ADD, onAdd: vi.fn() }));

    expect(options).toHaveLength(51);
    expect(options[0]).toContain('Hàng VT-001');
    expect(options[49]).toContain('Hàng VT-050');
    expect(options[50]).toBe(ADD);
  });

  it('finds a record past those by what is typed, the row that adds then naming the typed words', async () => {
    const onAdd = vi.fn();
    const box = drawn({ bare: ADD, onAdd });
    await user.type(box, 'vt-11');

    const options = await optionsOf(user, box);
    expect(options).toHaveLength(11);
    expect(options[9]).toContain('Hàng VT-119');
    await user.click(box);
    await user.click(screen.getByRole('option', { name: /vt-11”/ }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('vt-11');
  });

  it('draws the first 50 alone for whoever may not add', async () => {
    expect(await optionsOf(user, drawn())).toHaveLength(50);
  });
});

describe('a picker pressed on a phone', () => {
  const held = (value: string) => {
    atWidth('phone');
    const onChange = vi.fn();
    const onText = vi.fn();
    draw(
      <RecordPicker
        label="Sản phẩm"
        placeholder="Chọn"
        records={RECORDS}
        value={value}
        onChange={onChange}
        onText={onText}
        noMatch="Không có"
        clearable
      />,
      'vi',
    );
    return { onChange, onText };
  };

  it('changes nothing where the chosen row is pressed again, and takes another', async () => {
    const { onChange } = held('id-0');
    await pickRow(user, 'Sản phẩm', /VT-001/);
    expect(onChange).not.toHaveBeenCalled();
    await pickRow(user, 'Sản phẩm', /VT-002/);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('id-1');
  });

  it('lets the choice go by its cross', async () => {
    const { onChange, onText } = held('id-0');
    await user.click(screen.getByRole('button', { name: DICTIONARIES.vi.parts.unpick }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
    expect(onText).toHaveBeenLastCalledWith('');
    await user.click(screen.getByRole('button', { name: /Sản phẩm/ }));
    expect(await sheetOf('Sản phẩm')).toBeTruthy();
  });

  it('opens its sheet on the records that stand first, where it is given them', async () => {
    atWidth('phone');
    const onChange = vi.fn();
    draw(
      <RecordPicker
        label="Sản phẩm"
        placeholder="Chọn"
        records={RECORDS}
        value=""
        onChange={onChange}
        noMatch="Không có"
        recent={() => ['id-30']}
      />,
      'vi',
    );
    await user.click(screen.getByRole('button', { name: /Sản phẩm/ }));
    const sheet = await sheetOf('Sản phẩm');
    expect(sheet.getAllByRole('radio')).toHaveLength(1);
    await user.click(sheet.getByRole('radio', { name: /VT-031/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('id-30');
  });
});

describe('where a picker draws its list', () => {
  it('draws it inside the window its box is in, never in a portal at the end of the page', async () => {
    draw(
      <div data-testid="window">
        <RecordPicker
          label="Sản phẩm"
          placeholder="Chọn"
          records={RECORDS}
          value=""
          onChange={vi.fn()}
          noMatch="Không có"
        />
      </div>,
      'vi',
    );
    await user.click(screen.getByRole('combobox', { name: 'Sản phẩm' }));

    const list = await screen.findByRole('listbox');
    expect(screen.getByTestId('window').contains(list)).toBe(true);
  });

  it('opens it under the box, as wide as the box', async () => {
    await user.click(drawn());

    const dropdown = (await screen.findByRole('listbox')).closest<HTMLElement>(
      '.mantine-Popover-dropdown',
    )!;
    // The library's own settings for them; jsdom lays nothing out, a browser shows the places.
    expect(dropdown.getAttribute('data-position')).toBe('bottom-start');
    expect(dropdown.style.width).toMatch(/^\d+px$/);
  });
});

describe('a name typed and not chosen, as the window crosses 768', () => {
  function Held({ onText }: { onText: (text: string) => void }) {
    const [text, setText] = useState('');
    return (
      <RecordPicker
        label="Sản phẩm"
        placeholder="Chọn"
        records={RECORDS}
        value=""
        onChange={vi.fn()}
        text={text}
        onText={(next) => {
          setText(next);
          onText(next);
        }}
        noMatch="Không có"
      />
    );
  }

  it('is what a phone’s search opens on, holding no act closed, and the box from 768 starts from the text held', async () => {
    const onText = vi.fn();
    draw(<Held onText={onText} />, 'vi');
    await user.type(screen.getByRole('combobox', { name: 'Sản phẩm' }), 'vt-11');
    act(() => atWidth('phone'));
    await waitFor(() => expect(onText).toHaveBeenLastCalledWith(''));
    await user.click(screen.getByRole('button', { name: /Sản phẩm/ }));
    const sheet = await sheetOf('Sản phẩm');
    expect(sheet.getByRole<HTMLInputElement>('searchbox').value).toBe('vt-11');

    cleanup();
    atWidth('wide');
    draw(
      <RecordPicker
        label="Sản phẩm"
        placeholder="Chọn"
        records={RECORDS}
        value=""
        text="vt-11"
        onChange={vi.fn()}
        noMatch="Không có"
      />,
      'vi',
    );
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Sản phẩm' }).value).toBe(
      'vt-11',
    );
  });
});

describe('a picker whose label the page says on a line of its own', () => {
  const picker = (more: { labelHidden?: boolean; strong?: boolean }, value = 'a') => (
    <RecordPicker
      label="Khách hàng"
      placeholder="Chọn"
      records={[{ id: 'a', name: 'Minh', line: '', words: ['Minh'], phone: '' }]}
      value={value}
      onChange={vi.fn()}
      noMatch="Không có"
      {...more}
    />
  );

  it.each(['wide', 'phone'] as const)(
    'keeps its name for a reader at %s, and is drawn as before without the setting',
    (width) => {
      atWidth(width);
      const drawnWith = (more: { labelHidden?: boolean; strong?: boolean }) => {
        draw(picker(more), 'vi');
        expect(
          screen.getByRole(width === 'phone' ? 'button' : 'combobox', { name: /^Khách hàng/ }),
        ).toBeTruthy();
        // React's own ids differ from one draw to the next
        const html = plain(document.body.innerHTML).replace(/_r_\w+?_/g, '_r_');
        cleanup();
        return html;
      };
      const before = drawnWith({});

      expect(drawnWith({ labelHidden: false, strong: false })).toBe(before);
      expect(drawnWith({ labelHidden: true })).not.toBe(before);
      expect(drawnWith({ strong: true })).not.toBe(before);
    },
  );
});
