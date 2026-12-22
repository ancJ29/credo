import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { themeOf } from '../../design-system/appTheme';
import { Caption } from './Caption';

function drawn(node: React.ReactNode) {
  render(
    <MantineProvider theme={themeOf('#2f7d6d')} env="test">
      {node}
    </MantineProvider>,
  );
}

describe('Caption', () => {
  it('draws its words small and dimmed, as a paragraph, with no italic', () => {
    drawn(<Caption>Note</Caption>);

    const el = screen.getByText('Note');
    expect(el.tagName).toBe('P');
    expect(el.getAttribute('data-size')).toBe('sm');
    expect(el.getAttribute('style') ?? '').not.toContain('italic');
    expect(el.getAttribute('style') ?? '').toContain('dimmed');
  });

  it('passes its element and italic through', () => {
    drawn(
      <Caption component="span" italic>
        Note
      </Caption>,
    );

    const el = screen.getByText('Note');
    expect(el.tagName).toBe('SPAN');
    expect(el.getAttribute('style') ?? '').toContain('italic');
  });
});
