import { type ComponentProps, Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { deptColour, ROLES } from '../../design-system/tokens';
import classes from './UnitWords.module.css';

/** A person's department and position as words, wherever a screen names them (a list's row and table cell, a head's line, a card's field, an import's preview): the department's name in its colour (`slot`, 1 to 9: `--credo-dept-<slot>`) at the emphasis weight, then " · " and the position, the separator and a locked department in the secondary text's grey (`text-muted`) wherever they stand; a person with no department (`department` null) has the app's words for it, plain in the placeholder's grey, the separator kept with them as with a department; a missing position draws nothing. `noneHidden` (a company that holds no department) draws no words for a missing department, nor the separator; a person with neither then draws nothing, `before` alone where given. A line breaks between the department and the position, never inside either (each is one piece, wrapping within its place only where it is longer than the place), and the app's words for no department break balanced where they need two lines; the separator stays at the department's end. `before` is a head's plain words (a short name, a code) ahead of the unit, then " · " too. Each word is its own element, so a lookup by the department's or the position's words finds it. It takes the size of the line it stands in. */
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
export function HeadParts({ parts }: { parts: readonly string[] }) {
  return parts.map((part, at) => (
    <Fragment key={part}>
      {at > 0 && ' '}
      <span className={classes.head}>
        {part}
        {at < parts.length - 1 && '\u00a0·'}
      </span>
    </Fragment>
  ));
}
