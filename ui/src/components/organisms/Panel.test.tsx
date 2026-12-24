import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { ROLES, SPACING } from '../../design-system/tokens';
import { Panel } from './Panel';

describe('Panel', () => {
  it('a panel draws its edge and padding over what it holds, with no heading and no link', () => {
    draw(
      <Panel>
        <p>Inside</p>
      </Panel>,
    );

    const stack = screen.getByText('Inside').parentElement!;
    const panel = stack.parentElement!;
    expect(panel.getAttribute('data-with-border')).toBe('true');
    expect(panel.style.borderColor).toBe(ROLES.border);
    // Mantine writes 16px as 1rem in its scale.
    expect(SPACING.md).toBe('16px');
    expect(panel.style.padding).toBe('calc(1rem * var(--mantine-scale))');
    expect(stack.style.getPropertyValue('--stack-gap')).toBe('calc(1rem * var(--mantine-scale))');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('a label names the block; with none the block has no name', () => {
    const { rerender } = draw(
      <Panel label="Storage">
        <p>Inside</p>
      </Panel>,
    );
    expect(screen.getByLabelText('Storage').textContent).toBe('Inside');

    rerender(
      <Panel>
        <p>Inside</p>
      </Panel>,
    );
    expect(screen.queryByLabelText('Storage')).toBeNull();
    expect(screen.getByText('Inside').closest('[aria-label]')).toBeNull();
  });
});
