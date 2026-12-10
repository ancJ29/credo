import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { themeOf } from '../../design-system/appTheme';
import { createI18n } from '../../i18n';
import { atWidth } from '../../../tests/width';
import { DoorPage } from './DoorPage';
import { drawInFrame } from '../../../tests/frame';

const LANGS = [
  { language: 'vi' as const, name: 'Tiếng Việt' },
  { language: 'en' as const, name: 'English' },
];

function draw(props: Partial<Parameters<typeof DoorPage>[0]>) {
  return render(
    <I18nextProvider i18n={createI18n('vi')}>
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <DoorPage {...props}>
          <p>Card</p>
        </DoorPage>
      </MantineProvider>
    </I18nextProvider>,
  );
}

describe('DoorPage', () => {
  it('sweeps the whole screen in the brand’s gradient and holds the card', () => {
    const { container } = draw({});

    const root = container.querySelector<HTMLElement>('[style*="min-height"]')!;
    expect(root.getAttribute('style')).toContain('background: var(--credo-header-gradient)');
    expect(root.getAttribute('style')).toContain('min-height: var(--door-page-height, 100vh)');
    expect(root.contains(screen.getByText('Card'))).toBe(true);
  });

  it('the switch is drawn for two languages and an act, names the picked one and calls the act with the other', async () => {
    const onLanguage = vi.fn();
    draw({ languages: LANGS, onLanguage });

    expect(screen.getByRole('button', { name: 'Tiếng Việt' }).getAttribute('aria-current')).toBe(
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(onLanguage).toHaveBeenCalledWith('en');
  });

  it('no switch for one language or for no act', () => {
    const { unmount } = draw({ languages: LANGS.slice(0, 1), onLanguage: vi.fn() });
    expect(screen.queryByRole('group')).toBeNull();
    unmount();
    draw({ languages: LANGS });
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('each flag is a press of 44 px below 1200 and keeps its own size from 1200', () => {
    const { unmount } = draw({ languages: LANGS, onLanguage: vi.fn() });
    expect(
      screen.getByRole('button', { name: 'English' }).getAttribute('style') ?? '',
    ).not.toContain('min-height: var(--credo-press)');
    unmount();
    atWidth('rows');
    draw({ languages: LANGS, onLanguage: vi.fn() });
    const style = screen.getByRole('button', { name: 'English' }).getAttribute('style') ?? '';
    expect(style).toContain('min-height: var(--credo-press)');
    expect(style).toContain('min-width: var(--credo-press)');
  });

  it('review break 5: drawn in a frame whose window is a tablet’s or a phone’s, each flag is a press of 44 px though the page’s window is a PC’s', () => {
    const { body, leave } = drawInFrame(
      <DoorPage languages={LANGS} onLanguage={vi.fn()}>
        <p>Card</p>
      </DoorPage>,
      true,
    );

    expect(body.querySelector('button[aria-label="English"]')!.getAttribute('style')).toContain(
      'min-height: var(--credo-press)',
    );
    leave();
  });
});
