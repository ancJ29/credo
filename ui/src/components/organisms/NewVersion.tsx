import { useTranslation } from 'react-i18next';
import { ActionButton } from '../atoms/ActionButton';
import { FormMessage } from '../molecules/FormMessage';
import classes from './NewVersion.module.css';

/** The bar of a page that is older than the app: the offer (the site serves a newer page, drawn in the page’s flow above its content and only while no form is open) or the refusal (a save turned away because the page is behind, fixed at the top edge above a dialog, what was typed still in its box). One button reloads. */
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
