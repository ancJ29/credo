import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { readState, writeState } from './addressState';
import type { ListKeep } from './listKeep';
import { useCarried, useDeletedName } from './useDeletedName';
import { useListState } from './useListState';

const user = userEvent.setup({ delay: null });

type Mine = { q: string; page: number };

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** A list as the pages draw it: the name said above it, then its state, in the pages' own order. */
function List({ keep }: { keep?: ListKeep }) {
  const deleted = useDeletedName();
  useListState<Mine>({
    keep,
    list: 'staff',
    criteriaOf: (params) => ({ q: text(readState(params).q), page: 1 }),
    paramsOf: ({ q }) => writeState(q ? { q } : {}),
    stateOf: readState,
  });
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="said">{deleted ?? ''}</output>
      <button onClick={() => void navigate('/?x=2', { replace: true })}>narrow</button>
    </>
  );
}

/** The list opened and left again over one history entry, the entry's address and state shown outside it. */
function Visit({ keep }: { keep?: ListKeep }) {
  const [open, setOpen] = useState(true);
  const { search, state } = useLocation() as { search: string; state: unknown };
  return (
    <>
      <output aria-label="address">{search}</output>
      <output aria-label="state">{JSON.stringify(state)}</output>
      <button onClick={() => setOpen(!open)}>toggle</button>
      {open && <List keep={keep} />}
    </>
  );
}

const visit = (keep?: ListKeep) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/', search: '?x=1', state: { deleted: 'Lan' } }]}>
      <Visit keep={keep} />
    </MemoryRouter>,
  );
const said = () => screen.getByLabelText('said').textContent;
const entry = () => screen.getByLabelText('state').textContent;
const address = () => screen.getByLabelText('address').textContent;

describe('useDeletedName', () => {
  it('says the name for the visit and drops it from the history entry, keeping the address', async () => {
    visit();

    expect(said()).toBe('Lan');
    expect(entry()).toBe('null');
    expect(address()).toBe('?x=1');
    // the page stays: a narrowing of its own does not take the line away
    await user.click(screen.getByText('narrow'));
    expect(said()).toBe('Lan');
    expect(address()).toBe('?x=2');
  });

  it('says nothing where the page is opened anew from the same entry', async () => {
    visit();
    expect(said()).toBe('Lan');

    await user.click(screen.getByText('toggle'));
    await user.click(screen.getByText('toggle'));

    expect(said()).toBe('');
  });

  it('says nothing where no name was sent, and leaves the entry’s other state alone', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: { other: 1 } }]}>
        <Visit />
      </MemoryRouter>,
    );

    expect(said()).toBe('');
    expect(entry()).toBe('{"other":1}');
  });

  it('says it also where the device kept a narrowing, written over the bare address as the page opens', () => {
    const keep: ListKeep = { read: vi.fn(() => ({ q: 'kept' })), write: vi.fn() };
    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: { deleted: 'Lan' } }]}>
        <Visit keep={keep} />
      </MemoryRouter>,
    );

    expect(said()).toBe('Lan');
    expect(readState(new URLSearchParams(address()))).toEqual({ q: 'kept' });
  });
});

/** The list as the pages draw it, saying what the quick naming sent. */
function Said() {
  const { saved, deleted } = useCarried();
  return <output aria-label="said">{JSON.stringify({ saved, deleted })}</output>;
}

describe('useCarried', () => {
  const at = (state: unknown) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state }]}>
        <Said />
      </MemoryRouter>,
    );

  it('says how the quick naming went, once, with a count left out read as none', () => {
    at({ saved: { named: 2, skipped: 'x' } });

    expect(said()).toBe('{"saved":{"named":2,"skipped":0}}');
  });

  it('says nothing for state that holds neither', () => {
    at({ saved: 5 });

    expect(said()).toBe('{}');
  });
});
