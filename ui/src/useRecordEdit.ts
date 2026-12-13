import { useState } from 'react';
import type { RecordOutcome } from './components/organisms/SaveMessage';
import type { Refusal } from './page';
import { useSave } from './useSave';

/** A record page's edit, on `useSave`: whether the record is edited, the form drawn from the record as it stood (`drawn`, whose version a save goes out over, so a newer record that lands under an open form meets a conflict), the sections the last save changed (`keptOpen`), the save, and the outcome the page says (`outcome`, `'saved'` after a save, else what `useSave` kept). `doc` is the record as the copy holds it now, null before it is read; `editing` starts the page already editing. A form is drawn afresh (`formKey` changes, the page keys the form by it) when the edit starts or stops, after a save and after a reload, never after a change that is the person's own (`redraw`). */
export function useRecordEdit<Doc>(
  page: Refusal,
  doc: Doc | null,
  {
    editing: start = false,
    refusedOn400 = false,
  }: { editing?: boolean; refusedOn400?: boolean } = {},
) {
  const { busy, outcome: write, run, clear: clearWrite } = useSave<Doc>(page, { refusedOn400 });
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(start);
  const [formKey, setFormKey] = useState(0);
  const [kept, setKept] = useState<string[]>([]);
  // The record the form was drawn from, with the key it was drawn at; the doc is kept whole, so a save that lost can say what moved under it.
  const [held, setHeld] = useState<{ key: number; doc: Doc } | null>(null);
  if (doc && (held === null || held.key !== formKey)) setHeld({ key: formKey, doc });

  const outcome: RecordOutcome = saved ? 'saved' : (write?.kind ?? null);
  const afresh = () => setFormKey((n) => n + 1);
  const forget = () => {
    clearWrite();
    setSaved(false);
  };

  return {
    editing,
    /** Starts or stops the edit: the outcome is cleared, nothing is kept open and the form is drawn afresh from the record as it stands, or what was typed is dropped. */
    edit: (next: boolean) => {
      setEditing(next);
      forget();
      setKept([]);
      afresh();
    },
    formKey,
    /** The record the form was drawn from; null until the page has read it. */
    drawn: held?.doc ?? null,
    /** A change that is the person's own (a code, an email): the drawn record takes it and the form is not drawn afresh, so what was typed stays. */
    redraw: (update: (was: Doc) => Doc) =>
      setHeld((was) => was && { ...was, doc: update(was.doc) }),
    keptOpen: kept as readonly string[],
    saving: busy,
    outcome,
    /** The newer record a conflict met, where the refusal carried it: null otherwise. */
    theirs: write?.kind === 'conflict' ? write.current : null,
    /** What the BFF's refusal marked, when the write failed with one that did: null otherwise. */
    detail: !saved && write?.kind === 'failed' ? (write.detail ?? null) : null,
    /** Runs the write. Done: `put` takes the record it answered with (and the whole answer beside it), the `sections` it changed are kept open, the form is drawn afresh, the edit ends and the outcome is `'saved'`. A conflict: its outcome, and `onConflict`, handed the newer record the refusal carried (the page's copy takes it). A refusal or failure keeps what was typed. */
    save: async <R extends { kind: string; doc: Doc }>(
      call: () => Promise<R | { kind: 'conflict'; current?: Doc | null }>,
      {
        put,
        sections = [],
        onConflict,
      }: {
        put: (doc: Doc, answer: Exclude<R, { kind: 'conflict' }>) => void;
        sections?: string[];
        onConflict?: (theirs: Doc) => void;
      },
    ) => {
      setSaved(false);
      const met: { theirs: Doc | null } = { theirs: null };
      const done = await run(async () => {
        const result = await call();
        if (result.kind === 'conflict')
          met.theirs = (result as { current?: Doc | null }).current ?? null;
        return result;
      });
      if (done) {
        put(done.doc, done);
        setKept(sections);
        afresh();
        setEditing(false);
        setSaved(true);
      } else if (met.theirs) onConflict?.(met.theirs);
    },
    /** Nothing is kept open any more (the person left the tab the sections were open in); the form is not drawn afresh. */
    closeKept: () => setKept([]),
    /** A write the page made itself (a dialog's) took: the form starts afresh, with `kept` sections open and, where given, the edit on or off. */
    restart: ({
      kept: sections = [],
      editing: now,
    }: { kept?: string[]; editing?: boolean } = {}) => {
      setKept(sections);
      afresh();
      if (now !== undefined) setEditing(now);
    },
    /** The "reload" of a conflict: the outcome is cleared, nothing kept open, then `check` runs and the form is drawn afresh from what it found: the record `newer` takes from the check's answer where the check answers with it, else the record as the copy holds it by then. */
    reload: <Answer>(
      check: () => Promise<Answer>,
      newer?: (answer: Answer) => Doc | null | undefined,
    ) => {
      forget();
      setKept([]);
      return check().then((answer) => {
        const read = newer?.(answer);
        if (read) setHeld({ key: formKey + 1, doc: read });
        afresh();
      });
    },
    /** The outcome is cleared. */
    clear: forget,
  };
}
