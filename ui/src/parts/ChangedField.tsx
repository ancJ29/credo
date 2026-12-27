import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import classes from './settings.module.css';

/** A field with the mark "● Edited" at the right of its label's line while it differs from what is saved; the mark sits beside the label, never inside it, so the field's name to a reader is unchanged. A row (a switch) takes the mark beside its switch. */
export function ChangedField({
  changed,
  row,
  children,
}: {
  changed: boolean;
  row?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className={classes.changed} data-room={changed && row ? 'true' : undefined}>
      {children}
      {changed && (
        <span className={classes.changedMark} data-row={row ? 'true' : undefined}>
          {t('settings.edited')}
        </span>
      )}
    </div>
  );
}
