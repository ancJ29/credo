import { DEFAULT_LINE } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { FlowSetup } from './FlowSetup';

const doc = { line: DEFAULT_LINE, version: 'v1' };

describe('FlowSetup', () => {
  it('draws the title and the way back it is given', () => {
    draw(
      <FlowSetup
        head={{ title: 'Statuses', back: { href: '/settings', children: 'Settings' } }}
        doc={doc}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Statuses' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });

  it('draws the title with no way back where the page is given none (the one section open)', () => {
    draw(<FlowSetup head={{ title: 'Statuses' }} doc={doc} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Statuses' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('on a phone the head is the section pages’ title row, with nothing to edit yet', () => {
    atWidth('phone');
    draw(
      <FlowSetup
        head={{ title: 'Statuses', back: { href: '/settings', children: 'Settings' } }}
        doc={doc}
      />,
    );

    const row = screen
      .getByRole('heading', { level: 2, name: 'Statuses' })
      .closest<HTMLElement>('[data-title-row]')!;
    expect(row.contains(screen.getByRole('link', { name: 'Settings' }))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('says why a stored line is refused above the path', () => {
    draw(<FlowSetup head={{ title: 'Statuses' }} doc={{ ...doc, problem: 'hold at packed' }} />);

    const words = DICTIONARIES.en.settings.file;
    expect(screen.getByRole('alert').textContent).toBe(
      words.flow.replace('{{why}}', words.flowWhy.hold).replace('{{at}}', 'packed'),
    );
    expect(screen.getByRole('list', { name: DICTIONARIES.en.flow.kind.order })).toBeTruthy();
  });
});
