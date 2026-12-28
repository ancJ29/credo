import { Stack } from '@mantine/core';
import {
  createContext,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SaveBar } from '../components/organisms/SaveBar';

/** A section's two acts, as the page's one bar presses them. */
type Acts = { save: () => unknown; undo: () => void };
/** What the bar draws of a section: whether it holds a change, and whether it is saving. */
type State = { changed: boolean; busy: boolean };

type Page = {
  acts: RefObject<Map<string, Acts>>;
  report: (id: string, state: State | null) => void;
  saveAll: () => void;
};

const OnePage = createContext<Page | null>(null);

/**
 * One save bar for a page of several sections that each save their own record by their own route.
 * "Lưu thay đổi" saves every section that holds a change, one after another; one that fails keeps what
 * was typed, stays counted and says why in its place, and the saved ones are settled. "Hoàn tác" puts
 * every section back.
 */
export function OneSaveBar({ children }: { children: ReactNode }) {
  const acts = useRef(new Map<string, Acts>());
  const [sections, setSections] = useState<ReadonlyMap<string, State>>(new Map());
  const [saving, setSaving] = useState(false);
  const report = useCallback((id: string, state: State | null) => {
    setSections((was) => {
      const next = new Map(was);
      if (state) next.set(id, state);
      else next.delete(id);
      return next;
    });
  }, []);
  const changed = [...sections].filter(([, state]) => state.changed).map(([id]) => id);
  const busy = saving || [...sections.values()].some((state) => state.busy);
  // What the press reads as it is made: a section holds the page from its first draw.
  const latest = useRef({ changed, busy });
  useLayoutEffect(() => {
    latest.current = { changed, busy };
  });
  const page = useMemo(
    () => ({
      acts,
      report,
      saveAll: () => {
        const { changed, busy } = latest.current;
        if (busy) return;
        setSaving(true);
        void (async () => {
          for (const id of changed) await acts.current.get(id)?.save();
          setSaving(false);
        })();
      },
    }),
    [report],
  );
  return (
    <OnePage.Provider value={page}>
      <Stack gap="lg">
        {children}
        {changed.length > 0 && (
          <form
            onSubmit={(event: SubmitEvent) => {
              event.preventDefault();
              page.saveAll();
            }}
          >
            <SaveBar
              fields={changed}
              // its parts, not what was changed in them: no number
              count={false}
              problem={null}
              busy={busy}
              onUndo={() => changed.forEach((id) => acts.current.get(id)?.undo())}
            />
          </form>
        )}
      </Stack>
    </OnePage.Provider>
  );
}

/** Joins a section to its page's one save bar. Answers the section's own form: Enter in a box of it is the bar's press. */
export function useSavePart({ changed, busy, save, undo }: State & Acts) {
  const id = useId();
  const page = useContext(OnePage)!;
  useLayoutEffect(() => {
    const held = page.acts.current;
    held.set(id, { save, undo });
    return () => void held.delete(id);
  });
  useEffect(() => page.report(id, { changed, busy }), [page, id, changed, busy]);
  useEffect(() => () => page.report(id, null), [page, id]);
  return (event: SubmitEvent) => {
    event.preventDefault();
    page.saveAll();
  };
}
