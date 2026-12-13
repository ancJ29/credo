import { ActionButton } from '../atoms/ActionButton';
import { FormMessage } from '../molecules/FormMessage';

// What the last save of a record left: done, or what the write kept (a failure, a refusal for the person, a 400 the server refused, a newer record).
export type RecordOutcome = 'saved' | 'failed' | 'forbidden' | 'refused' | 'conflict' | null;

/** What a record's save left, said once: the save done (a green note), failed or not allowed (an error), refused by the server (an error; this and the save done only where the record has words for them) or met a newer record (a warning with its reload act, which the page answers by reading the record again). It takes the outcome and each outcome's words as props, and draws nothing for none. */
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
  return said === undefined ? null : <FormMessage kind={kind}>{said}</FormMessage>;
}
