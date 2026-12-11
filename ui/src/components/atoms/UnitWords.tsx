import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import classes from './UnitWords.module.css';

/** A person's department and position as words on a row's line: the department's name in its colour (`slot`, 1 to 9: `--credo-dept-<slot>`) at the emphasis weight, then " · " and the position in the line's grey; a locked person's department is in the line's grey too. A person with no department (`department` null) has the app's words for it, plain in the placeholder's grey; a missing position draws nothing. Each word is its own element, so a lookup by the department's or the position's words finds it. It takes the size and the line of the row it stands in. */
export function UnitWords({
  department,
  slot,
  position,
  locked,
}: {
  department: string | null;
  slot?: number;
  position?: string | null;
  locked?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className={classes.root}>
      {department ? (
        <span
          className={locked || slot === undefined ? classes.off : classes.department}
          style={
            locked || slot === undefined
              ? undefined
              : ({ '--dept': `var(--credo-dept-${slot})` } as CSSProperties)
          }
        >
          {department}
        </span>
      ) : (
        <span className={classes.none}>{t('staff.noDepartment')}</span>
      )}
      {position && (
        <>
          {' '}
          <span aria-hidden>·</span> <span>{position}</span>
        </>
      )}
    </span>
  );
}
