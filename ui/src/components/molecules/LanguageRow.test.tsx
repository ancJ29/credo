import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { themeOf } from '../../design-system/appTheme';
import { LanguageRow } from './LanguageRow';

const CHOICES = [
  { language: 'vi' as const, name: 'Tiếng Việt' },
  { language: 'en' as const, name: 'English' },
];

const draw = (current: 'vi' | 'en', languages = CHOICES) =>
  render(
    <MantineProvider theme={themeOf('#2f7d6d')} env="test">
      <LanguageRow label="Language" languages={languages} current={current} onLanguage={vi.fn()} />
    </MantineProvider>,
  );

describe('LanguageRow', () => {
  it('says the current language by its name beside its flag', () => {
    draw('en');

    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'English' })).toBeTruthy();
  });

  it('says the language’s code where the offered list does not name it', () => {
    draw('vi', CHOICES.slice(1));

    expect(screen.getByRole('button').textContent).toContain('vi');
  });
});
