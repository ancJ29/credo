import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { useCopy } from '../copies';
import type { PageProps } from '../page';
import { CopyFailed } from './CopyAge';

/**
 * What an order's or a note's page says of a read that failed, and what its retry reads. Where the company's steps
 * could not be read and none are held (`useLine`: no press of a step is drawn), `says` is one failed-read line with a
 * retry, which reads them again, and the record too where its own check failed; else the record's `CopyFailed`.
 * `reload` is the retry of a record that could not be read at all, and reads the steps with it.
 */
export function useRecordRead(
  page: PageProps,
  record: { checkFailed: boolean; check: () => unknown; reload: () => void },
) {
  const { t } = useTranslation();
  const steps = useCopy('list-fields', page);
  const unread = steps.status === 'failed';
  return {
    reload: () => {
      if (unread) steps.reload();
      record.reload();
    },
    says: unread ? (
      <FormMessage
        kind="error"
        act={
          <ActionButton
            meaning="other"
            onClick={() => {
              steps.reload();
              if (record.checkFailed) void record.check();
            }}
          >
            {t('common.retry')}
          </ActionButton>
        }
      >
        {t('common.partFailed')}
      </FormMessage>
    ) : (
      <CopyFailed failed={record.checkFailed} />
    ),
  };
}
