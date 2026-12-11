import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ROLES } from '../../design-system/tokens';
import { NoteBlock } from './NoteBlock';

const drawn = (act?: { label: string; to: string }) =>
  render(
    <MantineProvider env="test">
      <MemoryRouter>
        <NoteBlock icon={<svg data-testid="glyph" />} act={act}>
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
});
