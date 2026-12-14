import { Stack, Text } from '@mantine/core';
import type { ParseKeys } from 'i18next';
import { type ReactNode, type SubmitEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/organisms/PageHeader';
import { SaveBar } from '../components/organisms/SaveBar';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { TONES, WEIGHTS } from '../design-system/tokens';
import { SAVED_SHOWN_MS } from '../settingsGroups';
import { useSave } from '../useSave';

/** Clears an outcome that reads `saved` after the mark has been shown for `SAVED_SHOWN_MS`; `clear` is the state's own setter, so it is the same every render. */
export function useSavedFades(outcome: string | null, clear: (outcome: null) => void) {
  useEffect(() => {
    if (outcome !== 'saved') return;
    const timer = setTimeout(() => clear(null), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [outcome, clear]);
}

/** The answer of a save of ticks: saved, or someone's newer record. */
type TicksSaved<Doc> = { kind: 'saved'; doc: Doc } | { kind: 'conflict'; current: Doc };

/**
 * What a page of ticks holds, over the record read: the ticks as typed, the ones that differ from what is saved,
 * the "Saved" mark that fades, the save and what it said. A newer record from someone else keeps what was ticked
 * and offers theirs; "Undo" drops the typed ticks and what the last save said, and takes the other's version in.
 * `ticksOf` takes the ticks out of the record, `words` is each tick's key then its word, `text` the words of a failed save
 * and of a conflict, `save` the call over the ticks and the version read. Spread `page` into `TicksPage`.
 */
export function useTicks<
  Ticks extends Record<keyof Ticks, boolean>,
  Doc extends { version: string | null },
>({
  doc: first,
  ticksOf,
  words,
  text,
  save,
  onSignedOut,
}: {
  doc: Doc;
  ticksOf: (doc: Doc) => Ticks;
  words: readonly (readonly [keyof Ticks, ParseKeys, ...unknown[]])[];
  text: { failed: string; conflict: string };
  save: (ticks: Ticks, version: Doc['version']) => Promise<TicksSaved<Doc>>;
  onSignedOut: () => void;
}) {
  const { t } = useTranslation();
  /** The record as read, as saved, or as the other's version. */
  const [doc, setDoc] = useState(first);
  /** The ticks as changed here and not yet saved. */
  const [draft, setDraft] = useState<Ticks | null>(null);
  /** Whether the "Saved" mark is by the title: it fades after a few seconds. */
  const [saved, setSaved] = useState<'saved' | null>(null);
  const { busy, outcome, run, clear } = useSave<Doc>({ onSignedOut });
  useSavedFades(saved, setSaved);
  const ticks = draft ?? ticksOf(doc);
  /** Both ways back from a newer record, "Undo" and the press that offers theirs, take the other's version in. */
  const undo = () => {
    if (outcome?.kind === 'conflict' && outcome.current) setDoc(outcome.current);
    setDraft(null);
    clear();
  };
  return {
    ticks,
    tick: (key: keyof Ticks, ticked: boolean) =>
      setDraft((was) => ({ ...(was ?? ticksOf(doc)), [key]: ticked })),
    page: {
      saved: saved === 'saved',
      message: (
        <SaveMessage
          outcome={outcome?.kind ?? null}
          words={{
            saved: t('settings.savedMark'),
            failed: text.failed,
            forbidden: text.failed,
            conflict: text.conflict,
            reload: t('operator.ticksReload'),
          }}
          onReload={undo}
        />
      ),
      changed: words.filter(([key]) => ticks[key] !== ticksOf(doc)[key]).map(([, word]) => t(word)),
      busy,
      onUndo: undo,
      onSubmit: (event: SubmitEvent) => {
        event.preventDefault();
        setSaved(null);
        void run(() => save(ticks, doc.version)).then((done) => {
          if (!done) return;
          setDoc(done.doc);
          setDraft(null);
          setSaved('saved');
        });
      },
    },
  };
}

/**
 * A page of ticks saved as the root's settings are, as the operator draws the staff record's items
 * and a company's sign-in methods: the way back (above the title, and on a phone in its one title row), the intro, where there is one, as its subtitle, the
 * "Saved" mark by the title for a few seconds after a save, what the last save said, then the ticks
 * in the settings' column, and the save bar at the foot while a tick differs from what is saved.
 * The ticks are the caller's, and so are the words.
 */
export function TicksPage({
  title,
  intro,
  back,
  saved,
  message,
  changed,
  problem = null,
  busy,
  onUndo,
  onSubmit,
  children,
}: {
  title: string;
  intro?: string;
  back: { href: string; children: string };
  /** Whether the "Saved" mark is by the title. */
  saved: boolean;
  /** What the last save said, above the ticks. */
  message?: ReactNode;
  /** The ticks that differ from what is saved, each by its name; none hides the bar. */
  changed: readonly string[];
  /** Why the save is held while a tick differs, said in the bar beside it; none leaves the save open. */
  problem?: string | null;
  busy: boolean;
  onUndo: () => void;
  onSubmit: (event: SubmitEvent) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      <PageHeader
        title={title}
        back={back}
        subtitle={intro}
        actions={
          saved && (
            <Text role="status" fw={WEIGHTS.label} c={TONES.success}>
              {t('settings.savedMark')}
            </Text>
          )
        }
      />
      {message}
      <form onSubmit={onSubmit}>
        <Stack gap="lg">
          {children}
          {changed.length > 0 && (
            <SaveBar fields={changed} problem={problem} busy={busy} onUndo={onUndo} />
          )}
        </Stack>
      </form>
    </Stack>
  );
}
