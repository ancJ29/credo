import { type ComponentProps, Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { deptColour, ROLES, TOKENS } from '../../design-system/tokens';
import classes from './UnitWords.module.css';

/** See its gallery entry. */
export function UnitWords({
  department,
  slot,
  position,
  locked,
  before,
  noneHidden,
}: {
  department: string | null;
  slot?: number;
  position?: string | null;
  locked?: boolean;
  before?: ReactNode;
  noneHidden?: boolean;
}) {
  const { t } = useTranslation();
  const separator = (
    <span aria-hidden className={classes.separator}>
      {' '}
      ·
    </span>
  );
  if (noneHidden && !department && !position) return before ? <span>{before}</span> : null;
  const unit = (
    <span className={classes.root} style={{ color: ROLES['text-muted'] }}>
      {department ? (
        // One piece with the separator after it, as the words for none are: a line breaks before or after it, never inside the name.
        <span className={classes.piece}>
          <span
            className={classes.department}
            style={locked || slot === undefined ? undefined : { color: deptColour(slot) }}
          >
            {department}
          </span>
          {position && separator}
        </span>
      ) : noneHidden ? null : (
        <span className={classes.noneUnit}>
          <span className={classes.none}>{t('staff.noDepartment')}</span>
          {position && separator}
        </span>
      )}
      {position && (
        <>
          {' '}
          <span className={classes.position}>{position}</span>
        </>
      )}
    </span>
  );
  return before ? (
    <span>
      {before}
      {'\u00a0'}
      <span aria-hidden>·</span> {unit}
    </span>
  ) : (
    unit
  );
}

/** A person's department and position, as the parts that carry them take them. */
export type Unit = ComponentProps<typeof UnitWords>;

/** A head's plain words (a short name, a code, a phone) with " · " between them, for `before`: each one whole, so a line breaks between them alone. */
export function HeadParts({ parts, code }: { parts: readonly string[]; code?: string }) {
  return parts.map((part, at) => (
    <Fragment key={part}>
      {at > 0 && ' '}
      <span className={classes.head}>
        {part === code ? <span style={TOKENS.codeFace}>{part}</span> : part}
        {at < parts.length - 1 && '\u00a0·'}
      </span>
    </Fragment>
  ));
}
