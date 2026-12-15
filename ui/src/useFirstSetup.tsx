import type { FirstSetupView } from '@credo/shared';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router';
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
  return { view, draft, take, settle, keep };
}

const Held = createContext<FirstSetupHeld | null>(null);

/** What the app holds of the first setup, for its page. */
export function useFirstSetupHeld(): FirstSetupHeld {
  return useContext(Held)!;
}

/** Holds the setup for the pages under it, and opens the app on its page once an opening, wherever the address pointed, where the owner is asked. Nothing is written by it: the next opening asks again. */
export function FirstSetupHold({ held, children }: { held: FirstSetupHeld; children: ReactNode }) {
  const navigate = useNavigate();
  const sent = useRef(false);
  const ask = held.view?.ask === true;
  useEffect(() => {
    if (!ask || sent.current) return;
    sent.current = true;
    void navigate('/first-setup', { replace: true });
  }, [ask, navigate]);
  return <Held.Provider value={held}>{children}</Held.Provider>;
}
