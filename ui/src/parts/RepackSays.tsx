import { type OrderDoc, repackTo } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { useStateWord, useStatusWords } from '../flow';
import type { PageProps } from '../page';
import type { Lines } from './orderFormState';

/** Where a correction's save would take a packed order, where the company says a change of goods takes it back: read
 * off the order as it stands now, not as the form opened on it. Nothing where it would stay. */
export function RepackSays({ page, doc, sent }: { page: PageProps; doc: OrderDoc; sent: Lines }) {
  const { t } = useTranslation();
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const repack = page.repackOnCorrect ? repackTo(words.flow, doc.record, sent) : undefined;
  if (!repack) return null;
  return (
    <FormMessage kind="warning">
      {t('orders.correctReturns', {
        status:
          words.of('order', { ...doc.record, status: repack.status }) ?? stateWord(repack.status),
      })}
    </FormMessage>
  );
}
