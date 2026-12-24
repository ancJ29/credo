import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { ROLES } from '../../design-system/tokens';
import { NoteBlock } from './NoteBlock';

const drawn = (
  act?: { label: string; to: string },
  quiet?: { label: string; onClick: () => void },
) =>
  render(
    <MantineProvider env="test">
      <MemoryRouter>
        <NoteBlock icon={<svg data-testid="glyph" />} act={act} quiet={quiet}>
          Done on a computer.
        </NoteBlock>
      </MemoryRouter>
    </MantineProvider>,
  );

describe('NoteBlock', () => {
  it('draws its words in a muted panel beside its icon', () => {
    drawn();

    const panel = screen.getByTestId('note-block');
    expect(panel.getAttribute('style')).toContain(ROLES['surface-sunken']);
    expect(panel.contains(screen.getByTestId('glyph'))).toBe(true);
    expect(panel.textContent).toContain('Done on a computer.');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('given a way on, draws it as a button under the words', () => {
    drawn({ label: 'Back', to: '/staff' });

    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/staff');
  });

  it.each(['phone', 'rows', 'wide'] as const)(
    'given a quiet act too, draws one line at %s: the words, the way on and a close cross',
    async (width) => {
      atWidth(width);
      const onClick = vi.fn();
      drawn({ label: 'Set up', to: '/first-setup' }, { label: 'Never again', onClick });

      const link = screen.getByRole('link', { name: 'Set up' });
      expect(link.getAttribute('href')).toBe('/first-setup');
      expect(link.getAttribute('data-meaning')).toBe('other');
      const cross = screen.getByRole('button', { name: 'Never again' });
      expect(cross.getAttribute('data-meaning')).toBe('quiet');
      expect(cross.textContent).toBe('');
      const words = screen.getByText('Done on a computer.');
      expect(words.parentElement!.contains(cross)).toBe(true);
      expect(cross.parentElement).toBe(words.parentElement);
      expect(words.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(link.compareDocumentPosition(cross) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      await userEvent.click(cross);
      expect(onClick).toHaveBeenCalledOnce();
    },
  );

  it('with a quiet act alone draws only that act', () => {
    atWidth('wide');
    drawn(undefined, { label: 'Never again', onClick: vi.fn() });

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('button', { name: 'Never again' })).toBeTruthy();
  });
});
