import { useTranslation } from 'react-i18next';
import { ActionButton } from '../atoms/ActionButton';
import { FormMessage } from '../molecules/FormMessage';
import classes from './NewVersion.module.css';

/** See its gallery entry. */
export function NewVersion({
  state,
  onReload,
}: {
  state: 'offer' | 'refused';
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const message = (
    <FormMessage
      kind={state === 'offer' ? 'info' : 'warning'}
      act={
        <ActionButton meaning="other" onClick={onReload}>
          {t('crash.reload')}
        </ActionButton>
      }
    >
      {t(state === 'offer' ? 'newVersion.offer' : 'newVersion.refused')}
    </FormMessage>
  );
  return state === 'offer' ? message : <div className={classes.refused}>{message}</div>;
}
