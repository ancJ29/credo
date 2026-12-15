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

  it('given a quiet act too, draws the words, then the two acts under them on a phone', async () => {
    atWidth('phone');
    const onClick = vi.fn();
    drawn({ label: 'Set up', to: '/first-setup' }, { label: 'Never again', onClick });

    const link = screen.getByRole('link', { name: 'Set up' });
    expect(link.getAttribute('href')).toBe('/first-setup');
    expect(link.getAttribute('data-meaning')).toBe('other');
    const quiet = screen.getByRole('button', { name: 'Never again' });
    expect(quiet.getAttribute('data-meaning')).toBe('quiet');
    const words = screen.getByText('Done on a computer.');
    expect(words.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.compareDocumentPosition(quiet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(quiet);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('from a tablet’s width draws the words and the acts on one line', () => {
    atWidth('rows');
    drawn({ label: 'Set up', to: '/first-setup' }, { label: 'Never again', onClick: vi.fn() });

    const panel = screen.getByTestId('note-block');
    expect(panel.textContent).toContain('Done on a computer.');
    expect(screen.getByRole('link', { name: 'Set up' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Never again' })).toBeTruthy();
  });

  it('with a quiet act alone draws only that act', () => {
    atWidth('wide');
    drawn(undefined, { label: 'Never again', onClick: vi.fn() });

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('button', { name: 'Never again' })).toBeTruthy();
  });
});
