import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw as drawApp } from '../../../tests/render';
import { themeOf } from '../../design-system/appTheme';
import { TONES } from '../../design-system/tokens';
import { FormMessage } from './FormMessage';

const draw = (node: React.ReactNode) =>
  render(
    <MantineProvider theme={themeOf('#2f7d6d')} env="test">
      {node}
    </MantineProvider>,
  );

describe('FormMessage', () => {
  it('each kind draws its tone and speaks its role, a standing note as a note', () => {
    const kinds = [
      ['error', 'danger', 'alert'],
      ['warning', 'warning', 'alert'],
      ['success', 'success', 'status'],
      ['info', 'info', 'status'],
      ['saved', 'success', 'status'],
    ] as const;
    for (const [kind, tone, role] of kinds) {
      const { unmount } = draw(<FormMessage kind={kind}>{`Words of ${kind}`}</FormMessage>);
      const spoken = screen.getByRole(role);
      expect(spoken.textContent, kind).toBe(`Words of ${kind}`);
      expect(spoken.getAttribute('style'), kind).toContain(`--mantine-color-${TONES[tone]}-`);
      unmount();
    }
    draw(
      <FormMessage kind="warning" standing>
        Read at load
      </FormMessage>,
    );
    expect(screen.getByRole('note').textContent).toBe('Read at load');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a message spans the whole column it sits in, even a left-aligned one', () => {
    draw(<FormMessage kind="error">Wide</FormMessage>);
    expect(screen.getByRole('alert').getAttribute('style')).toContain('width: 100%');
  });

  it('a title, where given, sits above the words', () => {
    draw(
      <FormMessage kind="error" title="ACME-01">
        Could not move.
      </FormMessage>,
    );
    const message = screen.getByRole('alert');
    const title = screen.getByText('ACME-01');
    const words = screen.getByText('Could not move.');
    expect(message.contains(title)).toBe(true);
    expect(title.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('with no title, none is drawn', () => {
    draw(<FormMessage kind="info">Plain.</FormMessage>);
    expect(screen.getByRole('status').querySelector('.mantine-Alert-title')).toBeNull();
  });

  it('an act is laid out under the words, inside the message', () => {
    draw(
      <FormMessage kind="warning" act={<button type="button">Reload</button>}>
        Someone else saved.
      </FormMessage>,
    );
    const message = screen.getByRole('alert');
    const act = screen.getByRole('button', { name: 'Reload' });
    expect(message.contains(act)).toBe(true);
    expect(
      screen.getByText('Someone else saved.').compareDocumentPosition(act) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('a cross, where an act of closing is given, closes the message and does nothing else; with none, no cross is drawn', async () => {
    const close = vi.fn();
    const { unmount } = drawApp(
      <FormMessage kind="success" onClose={close}>
        Made.
      </FormMessage>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toContain('Made.');
    unmount();
    drawApp(<FormMessage kind="success">Made.</FormMessage>);
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });
});
