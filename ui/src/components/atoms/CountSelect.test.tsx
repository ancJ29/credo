import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { CountSelect } from './CountSelect';

const DATA = [
  { value: 'new', label: 'Mới' },
  { value: 'doing', label: 'Đang làm' },
  { value: 'done', label: 'Xong' },
];

const select = (value: string[], more: Partial<Parameters<typeof CountSelect>[0]> = {}) => {
  const onChange = vi.fn();
  const drawn = draw(
    <CountSelect
      label="Trạng thái"
      all="Tất cả trạng thái"
      many={(count) => `${count} trạng thái`}
      data={DATA}
      value={value}
      onChange={onChange}
      {...more}
    />,
    'vi',
  );
  return { ...drawn, onChange, field: screen.getByRole('combobox', { name: 'Trạng thái' }) };
};

describe('CountSelect', () => {
  it('says its "all" words while none is chosen, with no ✕', () => {
    const { field, container } = select([]);
    expect(field.getAttribute('placeholder')).toBe('Tất cả trạng thái');
    expect(container.querySelector('.mantine-InputClearButton-root')).toBeNull();
  });

  it('says the one choice’s words for one, and a count for more, never a pill for each', () => {
    const said = (container: HTMLElement) =>
      [...container.querySelectorAll('[class*="_said"]')].map((one) => one.textContent);
    const one = select(['doing']);
    expect(said(one.container)).toEqual(['Đang làm']);
    one.unmount();

    const two = select(['new', 'done']);
    expect(said(two.container)).toEqual(['2 trạng thái']);
  });

  it('says a chosen value no choice holds by its key', () => {
    const { container } = select(['gone']);
    expect(container.querySelector('[class*="_said"]')!.textContent).toBe('gone');
  });

  it('adds a choice from the list, and the ✕ clears them all', async () => {
    const { field, onChange, container } = select(['new']);
    fireEvent.click(field);
    fireEvent.click(await screen.findByRole('option', { name: 'Xong' }));
    expect(onChange).toHaveBeenLastCalledWith(['new', 'done']);

    fireEvent.click(container.querySelector('.mantine-InputClearButton-root')!);
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('is at least as wide as its longest words', () => {
    const { container } = select([]);
    // "Tất cả trạng thái" is the longest of its words: 17 characters.
    expect(container.querySelector<HTMLElement>('.mantine-MultiSelect-root')!.style.minWidth).toBe(
      'calc(17ch + 4rem)',
    );
  });

  it('takes a choice the same where it is told it stands in a popover', async () => {
    const { field, onChange } = select([], { inPopover: true });
    fireEvent.click(field);
    fireEvent.click(await screen.findByRole('option', { name: 'Mới' }));
    expect(onChange).toHaveBeenLastCalledWith(['new']);
  });
});
