import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { STATE_KEY, writeState } from './addressState';
import type { KeptList, ListKeep } from './listKeep';
import { PAGE_SIZE } from './design-system/tokens';

/** A narrowing: the criteria it sets, or a function of the newest criteria (the last written, not the last drawn) that gives them. */
export type ListPatch<C> = Partial<C> | ((newest: C) => Partial<C>);

/** What a list gives the hook: its kept name, its own reading and writing of the address, and what it cannot show. */
export type ListStateSetup<C extends { q: string; page: number }> = {
  /** What the device keeps of this list's narrowing, none where the page is shown without a device. */
  keep: ListKeep | undefined;
  /** The name the list keeps its narrowing under. */
  list: KeptList;
  /** The criteria an address holds. */
  criteriaOf: (params: URLSearchParams) => C;
  /** The address for criteria. */
  paramsOf: (criteria: C) => URLSearchParams;
  /** The state an address holds, as it is kept. */
  stateOf: (params: URLSearchParams) => Record<string, unknown>;
  /** The criteria less what the page cannot show (a criterion since removed): narrows nothing and is dropped at the next write. */
  shown?: (criteria: C) => C;
  /** Plain address keys that stand beside the state (a list's days): carried through every write and every restore, so a narrowing never drops them. */
  plain?: readonly string[];
};

/** `target` with the plain keys `from` holds. */
function withPlain(
  target: URLSearchParams,
  from: URLSearchParams,
  keys: readonly string[] = [],
  set: PlainPatch = {},
) {
  for (const key of keys) {
    const value = key in set ? (set[key] ?? null) : from.get(key);
    if (value !== null) target.set(key, value);
  }
  return target;
}

/** New values for plain keys, written with a narrowing in the one address: a text sets the key, `null` drops it. */
export type PlainPatch = Record<string, string | null>;

/**
 * A list's state: the criteria its address holds, the words typed, the narrowing the device kept
 * and a phone's "more". The address is read by the list's own reader; a narrowing writes it with `replace`, and two
 * before the router commits each build on the one before. An address set from outside (another page, the menu, the
 * history) sets the typed words, and a bare one takes the kept state, written over it so back never lands on the bare
 * address.
 */
export function useListState<C extends { q: string; page: number }>(setup: ListStateSetup<C>) {
  const [params, setParams] = useSearchParams();
  const raw = setup.criteriaOf(params);
  const criteria = setup.shown ? setup.shown(raw) : raw;
  // What is typed is kept here, and the address is written once a syllable is whole: a Vietnamese
  // letter is composed from several keystrokes, and rewriting the field mid-way would break it.
  const [typed, setTyped] = useState(criteria.q);
  // The addresses written and not yet seen back, the last of them the newest criteria.
  const written = useRef<{ address: string; criteria: C }[]>([]);
  const address = params.toString();
  // What the list remembers of its narrowing for this person (read when the address is set from outside, written at each narrowing).
  const latest = useRef(setup);
  const setAddress = useRef(setParams);
  useEffect(() => {
    latest.current = setup;
    setAddress.current = setParams;
  });
  useEffect(() => {
    const mine = written.current.findLastIndex((entry) => entry.address === address);
    if (mine >= 0) written.current.splice(0, mine + 1);
    else {
      // Another page, the menu or the history set the address: the box follows it.
      written.current = [];
      const now = new URLSearchParams(address);
      const { keep, list, criteriaOf, stateOf } = latest.current;
      // An address that names a state is the one kept; a bare one gets the kept state, written over it so back never lands on the bare address.
      const named = now.has(STATE_KEY);
      const kept = named ? stateOf(now) : keep?.read(list);
      if (kept) {
        keep?.write(list, kept);
        if (!named) {
          setAddress.current(withPlain(writeState(kept), now, latest.current.plain), {
            replace: true,
          });
        }
      }
      const words = criteriaOf(kept ? writeState(kept) : now).q;
      setTyped(words);
    }
  }, [address]);
  const narrow = (next: ListPatch<C>, plain?: PlainPatch) => {
    const base = written.current.at(-1)?.criteria ?? criteria;
    const patch = typeof next === 'function' ? next(base) : next;
    // Any narrowing, sort or size goes back to the first page; only a page's own press names its page.
    const made = { ...base, page: 1, ...patch };
    const newest = written.current.at(-1);
    const target = withPlain(
      setup.paramsOf(made),
      newest === undefined ? params : new URLSearchParams(newest.address),
      setup.plain,
      plain,
    );
    written.current.push({ address: target.toString(), criteria: made });
    setup.keep?.write(setup.list, setup.stateOf(target));
    setParams(target, { replace: true });
  };
  // A phone's "more", kept for this address only: any narrowing, or a way back, starts at the first rows.
  const [more, setMore] = useState({ address: '', count: 0 });
  const extra = more.address === address ? more.count : 0;
  return {
    criteria,
    typed,
    setTyped,
    narrow,
    /** The rows a phone shows: the first, and `PAGE_SIZE` more at each press of "more". */
    rowsShown: PAGE_SIZE * (1 + extra),
    /** One more press of "more" at this address. */
    showMore: () => setMore({ address, count: extra + 1 }),
  };
}
