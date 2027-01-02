import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { PageShell } from '../parts/PageShell';
import { RecordRouteContext } from '../recordPage';
import { Loaded } from './Loaded';
import { Shell } from './Shell';

const words = DICTIONARIES.en;
const brand = { name: 'Minh Phát', logo: 'data:image/png;base64,AAAA', logoOnColour: null };

const frame = (page: ReactNode) => (
  <Shell brand={brand} user="root" languages={['en']} onLanguage={vi.fn()} onSignOut={vi.fn()}>
    {page}
  </Shell>
);
const record = (href: string) => (
  <PageShell
    title="Order"
    status="ready"
    back={{ href, children: 'Back' }}
    card={{ parent: 'Orders' }}
  >
    <p>Body</p>
  </PageShell>
);
const bars = () => screen.queryAllByRole('navigation', { name: words.nav.menu }).length;

const ORDER = '/orders/1';

describe('a record’s page in the frame', () => {
  it('leaves the bottom bar out on a phone while it is drawn, and has it back as it goes, with no app bar at its address', () => {
    atWidth('phone');
    const { rerender } = draw(frame(<p>not there</p>), 'en', ORDER);
    expect(document.querySelector('header')).toBeNull();
    expect(bars()).toBe(2);

    rerender(frame(record('/orders')));
    expect(document.querySelector('header')).toBeNull();
    expect(bars()).toBe(1);
    expect(screen.getByTestId('record-top')).toBeTruthy();

    rerender(frame(<p>not there</p>));
    expect(document.querySelector('header')).toBeNull();
    expect(bars()).toBe(2);
  });

  it('keeps both bars for a page whose way back leads to no kind’s list (Settings)', () => {
    atWidth('phone');
    draw(frame(record('/settings')));

    expect(document.querySelector('header')).not.toBeNull();
    expect(bars()).toBe(2);
  });

  it('keeps both bars and draws no top row from a tablet’s width', () => {
    draw(frame(record('/orders')));

    expect(document.querySelector('header')).not.toBeNull();
    expect(bars()).toBe(2);
    expect(screen.queryByTestId('record-top')).toBeNull();
  });

  it('leaves both bars out on a phone from the first frame of a record route, and keeps the bottom bar as the way out of one that failed', () => {
    atWidth('phone');
    const loader = (status: 'loading' | 'failed' | 'ready', inRecord: boolean) =>
      frame(
        <RecordRouteContext.Provider value={inRecord}>
          <Loaded status={status} onRetry={vi.fn()}>
            <p>Body</p>
          </Loaded>
        </RecordRouteContext.Provider>,
      );
    const { rerender } = draw(loader('loading', true), 'en', ORDER);
    expect(document.querySelector('header')).toBeNull();
    expect(bars()).toBe(1);

    rerender(loader('failed', true));
    expect(document.querySelector('header')).toBeNull();
    expect(bars()).toBe(2);

    rerender(loader('loading', false));
    expect(document.querySelector('header')).toBeNull();
    expect(bars()).toBe(2);
  });
});
