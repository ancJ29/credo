import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { en } from '../../i18n/en';
import { vi } from '../../i18n/vi';
import { CheckList } from './CheckList';

const lines = [
  { text: 'Eight characters', met: true },
  { text: 'A digit', met: false },
];

describe('CheckList', () => {
  it('draws each line with its words, a met one ticked and an unmet one marked apart, each said to a reader of the screen', () => {
    draw(<CheckList lines={lines} />);

    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('data-met'))).toEqual(['true', 'false']);
    expect(within(items[0]).getByText('Eight characters')).toBeDefined();
    expect(within(items[0]).getByText(en.parts.met)).toBeDefined();
    expect(within(items[1]).getByText('A digit')).toBeDefined();
    expect(within(items[1]).getByText(en.parts.unmet)).toBeDefined();
    // a tick in one, none in the other
    expect(items[0].querySelector('.tabler-icon-check')).not.toBeNull();
    expect(items[1].querySelector('.tabler-icon-check')).toBeNull();
  });

  it('colours a met line in the success tone and an unmet one dimmed', () => {
    draw(<CheckList lines={lines} />);

    const [met, unmet] = screen
      .getAllByRole('listitem')
      .map((item) => item.querySelector('.mantine-Group-root')!);
    expect(met.getAttribute('style') ?? '').toContain('--mantine-color-success-');
    expect(unmet.getAttribute('style') ?? '').toContain('--mantine-color-dimmed');
  });

  it('says its states in the language shown', () => {
    draw(<CheckList lines={lines} />, 'vi');

    expect(screen.getByText(vi.parts.met)).toBeDefined();
    expect(screen.getByText(vi.parts.unmet)).toBeDefined();
  });
});
