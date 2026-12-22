import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate, useNavigationType } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { readState, writeState } from './addressState';
import { PAGE_SIZE } from './design-system/tokens';
import type { ListKeep } from './listKeep';
import { useListState, type ListStateSetup } from './useListState';

type Mine = { q: string; tag: string; page: number };

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const reading = (params: URLSearchParams): Mine => {
  const state = readState(params);
  return { q: text(state.q), tag: text(state.tag), page: Number(state.page ?? 1) };
};
const writing = ({ q, tag, page }: Mine) =>
  writeState({ ...(q && { q }), ...(tag && { tag }), ...(page > 1 && { page }) });

const kept = (state: Record<string, unknown> | null): ListKeep => ({
  read: vi.fn(() => state),
  write: vi.fn(),
});

/** A list of its own: two filters and a page, kept by `keep`. */
function Probe({
  keep,
  shown,
  plain,
}: {
  keep?: ListKeep;
  shown?: ListStateSetup<Mine>['shown'];
  plain?: ListStateSetup<Mine>['plain'];
}) {
  const list = useListState<Mine>({
    keep,
    list: 'staff',
    criteriaOf: reading,
    paramsOf: writing,
    stateOf: readState,
    shown,
    plain,
  });
  const navigate = useNavigate();
  const { search } = useLocation();
  return (
    <>
      <output aria-label="address">{decodeURIComponent(search)}</output>
      <output aria-label="how">{useNavigationType()}</output>
      <output aria-label="criteria">{JSON.stringify(list.criteria)}</output>
      <output aria-label="typed">{list.typed}</output>
      <output aria-label="rows">{list.rowsShown}</output>
      <button onClick={() => list.narrow({ tag: 'x' })}>tag</button>
      <button onClick={() => list.narrow({ tag: 'y' }, { day: '2026-12-25', to: null })}>
        days
      </button>
      <button
        onClick={() => {
          list.narrow({ q: 'a' });
          list.narrow((newest) => ({ q: `${newest.q}b` }));
        }}
      >
        twice
      </button>
      <button onClick={() => list.narrow({ page: 2 })}>page 2</button>
      <button onClick={() => list.narrow({ q: 'b' })}>q</button>
      <button onClick={() => list.setTyped('typing')}>type</button>
      <button onClick={list.showMore}>more</button>
      <button onClick={() => void navigate(`/?f=${writeState({ q: 'outside' }).get('f')}`)}>
        outside
      </button>
    </>
  );
}

const drawAt = (path: string, props: Parameters<typeof Probe>[0] = {}) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Probe {...props} />
    </MemoryRouter>,
  );

const criteriaNow = () => JSON.parse(screen.getByLabelText('criteria').textContent ?? '') as Mine;

describe('useListState', () => {
  it('two narrowings before the router commits build on each other, not on the address drawn', () => {
    drawAt('/');
    act(() => {
      screen.getByText('tag').click();
      screen.getByText('twice').click();
    });

    expect(criteriaNow()).toEqual({ q: 'ab', tag: 'x', page: 1 });
  });

  it('an address set from outside sets the typed words', async () => {
    drawAt('/', { keep: kept(null) });
    await userEvent.click(screen.getByText('type'));
    expect(screen.getByLabelText('typed').textContent).toBe('typing');

    await userEvent.click(screen.getByText('outside'));

    expect(screen.getByLabelText('typed').textContent).toBe('outside');
  });

  it('a bare address takes the kept state, written over it with replace', () => {
    const keep = kept({ q: 'kept' });
    drawAt('/', { keep });

    expect(criteriaNow().q).toBe('kept');
    expect(screen.getByLabelText('typed').textContent).toBe('kept');
    expect(screen.getByLabelText('how').textContent).toBe('REPLACE');
    expect(keep.write).toHaveBeenCalledWith('staff', { q: 'kept' });
  });

  it('an address that names a state is the one kept, and writes nothing over itself', () => {
    const keep = kept({ q: 'old' });
    drawAt(`/?f=${writeState({ q: 'mine' }).get('f')}`, { keep });

    expect(screen.getByLabelText('typed').textContent).toBe('mine');
    expect(screen.getByLabelText('how').textContent).toBe('POP');
    expect(keep.write).toHaveBeenCalledWith('staff', { q: 'mine' });
    expect(keep.read).not.toHaveBeenCalled();
  });

  it('a bare address with nothing kept stays bare', () => {
    const keep = kept(null);
    drawAt('/', { keep });

    expect(screen.getByLabelText('address').textContent).toBe('');
    expect(keep.write).not.toHaveBeenCalled();
  });

  it('a narrowing writes the address with replace, keeps it and goes back to page 1', async () => {
    const keep = kept(null);
    drawAt(`/?f=${writeState({ page: 3 }).get('f')}`, { keep });
    expect(criteriaNow().page).toBe(3);

    await userEvent.click(screen.getByText('q'));

    expect(criteriaNow()).toEqual({ q: 'b', tag: '', page: 1 });
    expect(screen.getByLabelText('how').textContent).toBe('REPLACE');
    expect(keep.write).toHaveBeenLastCalledWith('staff', { q: 'b' });

    await userEvent.click(screen.getByText('page 2'));
    expect(criteriaNow().page).toBe(2);
  });

  it('narrows without a device that keeps', async () => {
    drawAt('/');
    await userEvent.click(screen.getByText('tag'));

    expect(criteriaNow().tag).toBe('x');
  });

  it('what the page cannot show is dropped from the criteria it reads', () => {
    drawAt(`/?f=${writeState({ q: 'a', tag: 'gone' }).get('f')}`, {
      shown: (read) => ({ ...read, tag: '' }),
    });

    expect(criteriaNow()).toEqual({ q: 'a', tag: '', page: 1 });
  });

  it('"more" holds for its address only', async () => {
    drawAt('/');
    expect(screen.getByLabelText('rows').textContent).toBe(String(PAGE_SIZE));

    await userEvent.click(screen.getByText('more'));
    expect(screen.getByLabelText('rows').textContent).toBe(String(PAGE_SIZE * 2));
    await userEvent.click(screen.getByText('more'));
    expect(screen.getByLabelText('rows').textContent).toBe(String(PAGE_SIZE * 3));

    await userEvent.click(screen.getByText('tag'));
    expect(screen.getByLabelText('rows').textContent).toBe(String(PAGE_SIZE));
  });

  it('the plain keys a setup names stay through a narrowing, two before the router commits, and a restore', () => {
    const { unmount } = drawAt('/?day=2026-12-20&to=2026-12-22', { plain: ['day', 'to'] });
    act(() => {
      screen.getByText('tag').click();
      screen.getByText('twice').click();
    });
    const address = screen.getByLabelText('address').textContent ?? '';
    expect(address).toContain('day=2026-12-20&to=2026-12-22');
    expect(criteriaNow()).toEqual({ q: 'ab', tag: 'x', page: 1 });
    unmount();

    drawAt('/?day=2026-12-21', { plain: ['day', 'to'], keep: kept({ q: 'kept' }) });
    expect(criteriaNow().q).toBe('kept');
    expect(screen.getByLabelText('address').textContent).toContain('day=2026-12-21');
  });

  it('a narrowing given new plain keys writes them with it in the one address: a text sets the key, null drops it, and a key not named stays', async () => {
    drawAt('/?day=2026-12-20&to=2026-12-22', { plain: ['day', 'to'] });
    await userEvent.click(screen.getByText('days'));

    const address = screen.getByLabelText('address').textContent ?? '';
    expect(address).toContain('day=2026-12-25');
    expect(address).not.toContain('to=');
    expect(criteriaNow().tag).toBe('y');
  });

  it('without plain keys a narrowing writes the state alone, as before', async () => {
    drawAt('/?day=2026-12-20');
    await userEvent.click(screen.getByText('tag'));

    expect(screen.getByLabelText('address').textContent).not.toContain('day=');
  });
});
