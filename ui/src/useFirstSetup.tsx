import type { FirstSetupQuiet, FirstSetupView } from '@credo/shared';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { Draft } from './firstSetupDraft';

/** Where the owner's first setup stands as the app was opened, and what she has typed on its page: held by the app, so that the way back finds her boxes as she left them. `view` is what the opening was told (none for who is not asked); `draft` is none until the page first draws. */
export type FirstSetupHeld = {
  view: FirstSetupView | null;
  draft: Draft | null;
  /** What an opening or a sign-in was told, or none: the draft goes with the person. */
  take: (view?: FirstSetupView) => void;
  /** The setup stands as she left it: asked no more, and what she put off kept; `null` keeps the state it has (a setup begun stays begun). */
  settle: (state: FirstSetupView['state'] | null, quiet?: boolean) => void;
  keep: (draft: Draft | null) => void;
  /** A word put off for good (`on`), or taken back where its call failed: what the reminders on the staff list read. */
  quieten: (word: FirstSetupQuiet, on: boolean) => void;
};

export function useFirstSetup(): FirstSetupHeld {
  const [view, setView] = useState<FirstSetupView | null>(null);
  const [draft, keep] = useState<Draft | null>(null);
  const take = useCallback((told?: FirstSetupView) => {
    setView(told ?? null);
    keep(null);
  }, []);
  const settle = useCallback((state: FirstSetupView['state'] | null, quiet = false) => {
    setView(
      (held) =>
        held && {
          state: state ?? held.state,
          ask: false,
          quiet: quiet && !held.quiet.includes('ask') ? [...held.quiet, 'ask'] : held.quiet,
        },
    );
  }, []);
  const quieten = useCallback((word: FirstSetupQuiet, on: boolean) => {
    setView(
      (held) =>
        held && {
          ...held,
          quiet: [...held.quiet.filter((one) => one !== word), ...(on ? [word] : [])],
        },
    );
  }, []);
  return { view, draft, take, settle, keep, quieten };
}

const Held = createContext<FirstSetupHeld | null>(null);

/** What the app holds of the first setup, for its page. */
export function useFirstSetupHeld(): FirstSetupHeld {
  return useContext(Held)!;
}

/** What the app holds of the first setup, or none where nothing holds it (a page drawn alone): the reminders on the staff list draw nothing then. */
export function useFirstSetupHeldIfAny(): FirstSetupHeld | null {
  return useContext(Held);
}

/** Whether the setup's address was opened by the app's own opening (it leaves that mark on the entry, as `edit` and `before` are left): the entry's own, so Back and a reload find the button she left. */
export function useAskedHere(): boolean {
  return (useLocation().state as { asked?: unknown } | null)?.asked === true;
}

/** Holds the setup for the pages under it, and opens the app on its page once an opening, wherever the address pointed, where the owner is asked, marking the entry so that the page knows how she came. Nothing is written by it: the next opening asks again, and the app never sends her back by itself. */
export function FirstSetupHold({ held, children }: { held: FirstSetupHeld; children: ReactNode }) {
  const navigate = useNavigate();
  const sent = useRef(false);
  const ask = held.view?.ask === true;
  useEffect(() => {
    if (!ask || sent.current) return;
    sent.current = true;
    void navigate('/first-setup', { replace: true, state: { asked: true } });
  }, [ask, navigate]);
  return <Held.Provider value={held}>{children}</Held.Provider>;
}
