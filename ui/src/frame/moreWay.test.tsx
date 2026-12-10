import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { OPERATOR_PAGES } from '../operatorNav';
import { PAGES } from '../nav';
import { useMoreWay } from './moreWay';
import { FrameContext, type FrameParts } from './Shell';

const frame = (parts: Partial<FrameParts> = {}): FrameParts => ({
  pages: PAGES,
  links: [{ to: '/password', label: 'Password' }],
  languages: ['en'],
  onLanguage: vi.fn(),
  onSignOut: vi.fn(),
  ...parts,
});

function Reads() {
  const way = useMoreWay();
  return <p>{way ? `${way.to}|${way.label}|${way.words}` : 'none'}</p>;
}

const at = (path: string, parts?: Partial<FrameParts>) =>
  draw(
    <FrameContext value={frame(parts)}>
      <Reads />
    </FrameContext>,
    'en',
    path,
  );

describe('useMoreWay', () => {
  it('names More for a page the bar leaves out, which a row of the More page opens', () => {
    at('/products');

    expect(screen.getByText('/more|More|More')).toBeDefined();
  });

  it('names More for one of the person’s own links, whatever a closing slash', () => {
    at('/password/');

    expect(screen.getByText('/more|More|More')).toBeDefined();
  });

  it('names the operator’s own More page for the operator’s pages', () => {
    at('/operator/activity', { pages: OPERATOR_PAGES, links: [] });

    expect(screen.getByText('/operator/more|More|More')).toBeDefined();
  });

  it('names nothing for a page of the bar, a page under a More page’s page, or the More page itself', () => {
    for (const path of ['/orders', '/settings/staff', '/more']) {
      const drawn = at(path);
      expect(screen.getByText('none')).toBeDefined();
      drawn.unmount();
    }
  });

  it('names nothing outside the frame', () => {
    draw(<Reads />, 'en', '/products');

    expect(screen.getByText('none')).toBeDefined();
  });
});
