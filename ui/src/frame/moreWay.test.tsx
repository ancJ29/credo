import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { OPERATOR_PAGES } from '../operatorNav';
import { PAGES } from '../nav';
import { useMoreWay, useParentName } from './moreWay';
import { FrameContext, type FrameParts } from './Shell';

const frame = (parts: Partial<FrameParts> = {}): FrameParts => ({
  pages: PAGES,
  links: [{ to: '/password', label: 'Password' }],
  languages: ['en'],
  onLanguage: vi.fn(),
  onSignOut: vi.fn(),
  morePath: '/more',
  pathname: '/',
  ...parts,
});

function Reads() {
  const way = useMoreWay();
  return <p>{way ? `${way.to}|${way.label}|${way.words}` : 'none'}</p>;
}

const at = (path: string, parts?: Partial<FrameParts>) =>
  draw(
    <FrameContext value={frame({ pathname: path, ...parts })}>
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

  it('names More for the profile a person’s More lists, and nothing for the password it left to the profile’s page', () => {
    // the frame as the Shell builds it: the profile on top, the links without it
    const top = [{ to: '/me', label: 'Profile' }];
    const profile = at('/me', { top, links: [] });
    expect(screen.getByText('/more|More|More')).toBeDefined();
    profile.unmount();

    at('/password', { top, links: [] });

    expect(screen.getByText('none')).toBeDefined();
  });

  it('names the operator’s own More page for the operator’s pages', () => {
    at('/operator/activity', {
      pages: OPERATOR_PAGES,
      links: [],
      morePath: '/operator/more',
    });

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

function Names({ href }: { href: string }) {
  return <p>{useParentName(href) ?? 'none'}</p>;
}

describe('useParentName', () => {
  it('names the menu page an address leads to, a query after it left out, the operator’s pages too', () => {
    const staff = draw(<Names href="/staff?q=lan" />);
    expect(screen.getByText('Staff')).toBeDefined();
    staff.unmount();

    draw(<Names href="/operator/clients" />);

    expect(screen.getByText('Clients')).toBeDefined();
  });

  it('names nothing for an address no menu page is at', () => {
    draw(<Names href="/operator/companies/abc" />);

    expect(screen.getByText('none')).toBeDefined();
  });
});
