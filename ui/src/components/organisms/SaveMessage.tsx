import { ActionButton } from '../atoms/ActionButton';
import { FormMessage } from '../molecules/FormMessage';

// What the last save of a record left: done, or what the write kept (a failure, a refusal for the person, a 400 the server refused, a newer record).
export type RecordOutcome = 'saved' | 'failed' | 'forbidden' | 'refused' | 'conflict' | null;

/** See its gallery entry. */
export function SaveMessage({
  outcome,
  words,
  onReload,
}: {
  outcome: RecordOutcome;
  words: {
    saved?: string;
    failed: string;
    forbidden: string;
    refused?: string;
    conflict: string;
    reload: string;
  };
  onReload: () => void;
}) {
  if (outcome === null) return null;
  if (outcome === 'conflict') {
    return (
      <FormMessage
        reveal
        kind="warning"
        act={
          <ActionButton meaning="other" onClick={onReload}>
            {words.reload}
          </ActionButton>
        }
      >
        {words.conflict}
      </FormMessage>
    );
  }
  const said = words[outcome];
  const kind = outcome === 'saved' ? 'saved' : 'error';
  return said === undefined ? null : (
    <FormMessage reveal={outcome !== 'saved'} kind={kind}>
      {said}
    </FormMessage>
  );
}
