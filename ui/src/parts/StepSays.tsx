import { useTranslation } from 'react-i18next';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { failedWords } from '../failedWords';
import type { Outcome } from '../useSave';

/**
 * What an act on an order or its delivery left: failed (what the server's refusal marked said as what it is), not
 * allowed, or over someone else's newer record, whose press shows it. The message goes with the record shown.
 */
export function StepSays<Doc>({
  save,
  failed,
  forbidden,
  words,
  onTheirs,
  onClose,
}: {
  /** The act's save (`useSave`'s); `clear` is left out where the page's `onTheirs` clears it. */
  save: { outcome: Outcome<Doc>; clear?: () => void };
  failed: string;
  forbidden: string;
  /** A newer record's sentence and its press, where they are not the order's own. */
  words?: { conflict: string; reload: string };
  /** Shows their newer record, where the refusal carried it. */
  onTheirs?: (current: Doc) => void;
  /** Closes the window the message is said in, at the press that shows theirs. */
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const { outcome } = save;
  return (
    <SaveMessage
      outcome={outcome?.kind ?? null}
      words={{
        failed: failedWords(t, failed, outcome?.kind === 'failed' ? outcome.detail : null),
        forbidden,
        conflict: words?.conflict ?? t('orders.conflict'),
        reload: words?.reload ?? t('orders.showTheirs'),
      }}
      onReload={() => {
        onClose?.();
        // a refusal that carried no record has nothing to show: its message stays
        if (outcome?.kind !== 'conflict' || !outcome.current) return;
        save.clear?.();
        onTheirs?.(outcome.current);
      }}
    />
  );
}
