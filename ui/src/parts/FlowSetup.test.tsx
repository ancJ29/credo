import { DEFAULT_FLOW } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { FlowSetup } from './FlowSetup';

const doc = { flow: DEFAULT_FLOW, version: 'v1' };

describe('FlowSetup', () => {
  it('draws the title and the way back it is given', () => {
    draw(
      <FlowSetup
        head={{ title: 'Statuses', back: { href: '/settings', children: 'Settings' } }}
        doc={doc}
        page={{ onSignedOut: vi.fn() }}
        save={vi.fn()}
        put={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Statuses' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });

  it('draws the title with no way back where the page is given none (the one section open)', () => {
    draw(
      <FlowSetup
        head={{ title: 'Statuses' }}
        doc={doc}
        page={{ onSignedOut: vi.fn() }}
        save={vi.fn()}
        put={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Statuses' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
