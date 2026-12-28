import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PHONE_QUERY } from '../../design-system/tokens';
import { Tag } from '../atoms/Tag';
import { OpenableRow } from './OpenableRow';

const realMatchMedia = window.matchMedia.bind(window);
/** The screen is a phone's width, as the media query answers it. */
const onAPhone = () => {
  window.matchMedia = vi.fn((query: string) => ({
    ...realMatchMedia(query),
    matches: query === PHONE_QUERY,
  }));
};
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

describe('OpenableRow', () => {
  it('draws its name, and a note, a mark and a tick only where it is given them', () => {
    const { rerender } = draw(
      <OpenableRow name="Kho" open={false} onToggle={vi.fn()} openLabel="Edit Kho" />,
    );
    expect(screen.getByText('Kho')).toBeDefined();
    expect(screen.queryByRole('checkbox')).toBeNull();

    rerender(
      <OpenableRow
        name="Kho"
        note="5 people"
        mark="Text"
        tick={{ label: 'In the list', checked: true, onChange: vi.fn() }}
        open={false}
        onToggle={vi.fn()}
        openLabel="Edit Kho"
      />,
    );
    expect(screen.getByText('5 people')).toBeDefined();
    expect(screen.getByText('Text')).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'In the list' }).checked).toBe(
      true,
    );
  });

  it('draws its name in a department’s colour only where it is given a slot', () => {
    const { rerender } = draw(
      <OpenableRow name="Kho" slot={4} open={false} onToggle={vi.fn()} openLabel="Edit Kho" />,
    );
    expect(screen.getByText('Kho').getAttribute('style')).toContain('var(--credo-dept-4)');

    rerender(<OpenableRow name="Kho" open={false} onToggle={vi.fn()} openLabel="Edit Kho" />);
    expect(screen.getByText('Kho').getAttribute('style') ?? '').not.toContain('--credo-dept-');
  });

  it('reports the tick and the pencil, and draws what is put under it only while open', async () => {
    const onToggle = vi.fn();
    const onChange = vi.fn();
    const row = (open: boolean) => (
      <OpenableRow
        name="Kho"
        tick={{ label: 'In the list', checked: false, onChange }}
        open={open}
        onToggle={onToggle}
        openLabel="Edit Kho"
      >
        <p>Under the row</p>
      </OpenableRow>
    );
    const { rerender } = draw(row(false));
    const pencil = screen.getByRole('button', { name: 'Edit Kho' });
    expect(pencil.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Under the row')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Edit Kho' })).toBeNull();

    await userEvent.click(pencil);
    await userEvent.click(screen.getByRole('checkbox', { name: 'In the list' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(row(true));
    expect(
      within(screen.getByRole('group', { name: 'Edit Kho' })).getByText('Under the row'),
    ).toBeDefined();
    expect(screen.getByRole('button', { name: 'Edit Kho' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('opens from a press anywhere on the row, and a press on the tick only ticks', async () => {
    const onToggle = vi.fn();
    const onChange = vi.fn();
    draw(
      <OpenableRow
        name="Kho"
        tick={{ label: 'In the list', checked: false, onChange }}
        open={false}
        onToggle={onToggle}
        openLabel="Edit Kho"
      />,
    );

    await userEvent.click(screen.getByText('Kho'));
    expect(onToggle).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('checkbox', { name: 'In the list' }));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('gives the tick its own words at every width, and pressing them ticks without opening the row', async () => {
    const onToggle = vi.fn();
    const onChange = vi.fn();
    draw(
      <OpenableRow
        name="Kho"
        tick={{ label: 'In the list: Kho', words: 'In the list', checked: false, onChange }}
        open={false}
        onToggle={onToggle}
        openLabel="Edit Kho"
      />,
    );

    expect(screen.getByRole('checkbox', { name: 'In the list: Kho' })).toBeDefined();
    await userEvent.click(screen.getByText('In the list'));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(onToggle).not.toHaveBeenCalled();
    // the words are drawn for every width, none hidden from a wider window
    expect(screen.getByText('In the list').getAttribute('class') ?? '').not.toContain('hidden');
  });

  it('draws its mark as the brand’s own tag, light, as every value tag', () => {
    const { container: alone } = draw(<Tag>Text</Tag>);
    const tag = alone.querySelector('.mantine-Badge-root')!.outerHTML;
    cleanup();
    draw(
      <OpenableRow name="Kho" mark="Text" open={false} onToggle={vi.fn()} openLabel="Edit Kho" />,
    );

    expect(screen.getByText('Text').closest('.mantine-Badge-root')!.outerHTML).toBe(tag);
  });

  it('marks a row that has a tick or a mark, so it lays its name on a line of its own and its mark, note and tick under it', () => {
    const row = (withTick: boolean) => (
      <OpenableRow
        name="Kho"
        note="5 people"
        mark="Text"
        tick={
          withTick
            ? { label: 'In the list', words: 'Show', checked: true, onChange: vi.fn() }
            : undefined
        }
        open={false}
        onToggle={vi.fn()}
        openLabel="Edit Kho"
      />
    );
    const { container, rerender } = draw(row(true));
    const head = container.querySelector('[data-tick]')!;
    expect(head.getAttribute('data-tick')).toBe('true');
    for (const part of [
      screen.getByText('Kho'),
      screen.getByText('Text'),
      screen.getByText('5 people'),
      screen.getByRole('checkbox', { name: 'In the list' }),
      screen.getByRole('button', { name: 'Edit Kho' }),
    ])
      expect(head.contains(part)).toBe(true);

    rerender(row(false));

    expect(container.querySelector('[data-tick]')).not.toBeNull();

    rerender(
      <OpenableRow
        name="Kho"
        note="5 people"
        open={false}
        onToggle={vi.fn()}
        openLabel="Edit Kho"
      />,
    );

    expect(container.querySelector('[data-tick]')).toBeNull();
  });

  it('on a phone draws what it holds as a full-screen step titled by the row, its Done closing it and saving nothing; from 768 it stays under the row', async () => {
    const onToggle = vi.fn();
    const row = (open: boolean) => (
      <OpenableRow name="Kho" open={open} onToggle={onToggle} openLabel="Edit Kho">
        <p>Under the row</p>
      </OpenableRow>
    );
    onAPhone();
    const { rerender } = draw(row(false));
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(row(true));
    const step = await screen.findByRole('dialog', { name: 'Kho' });
    expect(within(step).getByText('Under the row')).toBeDefined();
    expect(within(step).getByRole('group', { name: 'Edit Kho' })).toBeDefined();
    // Done stands in the step's foot, after all it holds, which the stylesheet fixes to the screen's foot
    const done = within(step).getByRole('button', { name: 'Done' });
    const foot = done.closest('[data-step-foot]')!;
    expect(foot.parentElement!.lastElementChild).toBe(foot);
    await userEvent.click(done);
    expect(onToggle).toHaveBeenCalledTimes(1);
    await userEvent.click(within(step).getByRole('button', { name: 'Close' }));
    expect(onToggle).toHaveBeenCalledTimes(2);

    cleanup();
    window.matchMedia = realMatchMedia;
    draw(row(true));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(
      within(screen.getByRole('group', { name: 'Edit Kho' })).getByText('Under the row'),
    ).toBeDefined();
  });
});
