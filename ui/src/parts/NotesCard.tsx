import {
  avatarLetters,
  type DeliveryRequest,
  type FlowColour,
  type FlowIcon,
  type Language,
  numberOrder,
  type Reconciliation,
} from '@credo/shared';
import type { CSSProperties, ReactNode } from 'react';
import { IconChevronRight, IconLock, IconSquarePlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { NoteMark } from '../components/atoms/NoteMark';
import { StopNumber } from '../components/atoms/StopNumber';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { ActionMenu, type MenuAct } from '../components/atoms/ActionMenu';
import { CardFrame } from '../components/atoms/CardFrame';
import { LeadingLine } from './RoundLine';
import { flowTone, STATUS_BUTTON } from '../design-system/tokens';
import { useIconSizes } from '../iconSizes';
import { isLate, isUrgent } from '../deliveryMarks';
import { timeOn } from '../day';
import { useCollectWords, useMoney, toCollectShown } from '../number';
import { type Cell, DeliveryTable, deliveryPath, driverDayPath } from './DayDeliveries';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import classes from './NotesCard.module.css';
import { PersonName } from '../components/atoms/PersonName';
import type { PageProps } from '../page';
import { staffPathFor } from './personPaths';
import type { Stops } from '../stops';

/** The notes of a day in the order a driver's card draws them: late first, then urgent, then the rest by number. */
export function sortedNotes(notes: readonly DeliveryRequest[], today: string): DeliveryRequest[] {
  const rank = (note: DeliveryRequest) => (isLate(note, today) ? 0 : isUrgent(note) ? 1 : 2);
  return [...notes].sort((a, b) => rank(a) - rank(b) || numberOrder(a.number, b.number));
}

/**
 * One driver's card on the delivery notes list: the driver's circle and name with how many notes they hold (and, on a
 * computer, how many are delivered), the day's close row inside it where the company reconciles (a link to the close: open, grey, with the sum to bring
 * back; closed, green, with the time and whether the cash matched), then the notes: a phone's row is the customer over
 * the number (the marks before it) and the total over the badge, a tablet's has the total and the badge beside both (the name wraps, never cut), and on a computer a table.
 */
export function NotesCard({
  driver,
  slot,
  notes,
  count = notes.length,
  day,
  today,
  whole,
  wide,
  collects,
  toCollect,
  delivered,
  closed,
  reconciles = true,
  language,
  cells,
  word,
  colour,
  icon,
  onQuick,
  user,
  stops,
  line,
  acts = [],
}: {
  /** The card's own acts: one is a line under the head, two or more the head's "⋯". */
  acts?: MenuAct[];
  /** The line of the driver's round, under the head. */
  line?: ReactNode;
  /** The driver's round, where the company has one; the notes come in its order. */
  stops?: Stops | null | undefined;
  /** Who reads: the driver and, in the table, the customer and the order are links for whoever may open them. */
  user?: PageProps['user'];
  driver: { id: string; name: string };
  /** The colour slot of the driver's department, null for one with none; left out where the reader holds no staff's list. */
  slot?: number | null | undefined;
  notes: readonly DeliveryRequest[];
  /** How many notes the driver holds on the day, where the page draws only some of them (a narrowing); left out, the notes drawn. */
  count?: number;
  day: string;
  today: string;
  /** Every day is read: the count and the sum are of all the notes, so they are drawn only then. */
  whole: boolean;
  /** On a computer: the table and the close pill in the head. */
  wide: boolean;
  /** The sum a note collects is drawn to this person. */
  collects: boolean;
  /** The sum the driver brings back, of the delivered notes. */
  toCollect: number;
  delivered: number;
  closed: Reconciliation | undefined;
  /** The company reconciles: off, the card holds no close row and no close pill. */
  reconciles?: boolean;
  language: Language;
  cells: readonly Cell[];
  word: (note: DeliveryRequest) => string | undefined;
  colour: (note: DeliveryRequest) => FlowColour | undefined;
  icon: (note: DeliveryRequest) => FlowIcon | undefined;
  onQuick: (id: string) => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const collectWords = useCollectWords();
  const icons = useIconSizes();
  const gap = closed?.difference;
  const tone = flowTone('success');
  const close = reconciles && (
    <Link
      to={driverDayPath(day, driver.id)}
      className={classes.close}
      aria-label={t('reconcile.openFor', { name: driver.name })}
      data-closed={closed ? '' : undefined}
      style={
        closed && tone
          ? ({ '--close-bg': tone.tint, '--close-ink': tone.text } as CSSProperties)
          : ({ '--close-bg': STATUS_BUTTON.plain.bg } as CSSProperties)
      }
    >
      {closed ? (
        <IconLock size={icons.bar} aria-hidden />
      ) : (
        <IconSquarePlus size={icons.bar} aria-hidden />
      )}
      <span className={classes.closeText}>
        <span className={classes.closeName}>{t('reconcile.open')}</span>
        <span className={classes.closeLine}>
          {closed
            ? t('reconcile.rowClosedAt', { time: timeOn(closed.closedAt, day, language) })
            : collects
              ? t('orders.collectTotal')
              : t('reconcile.dayOpen')}
        </span>
      </span>
      <span className={classes.closeValue}>
        {closed
          ? gap === undefined
            ? ''
            : gap === 0
              ? t('reconcile.rowMatch')
              : gap < 0
                ? t('reconcile.rowShort', { amount: money(-gap) })
                : t('reconcile.rowOver', { amount: money(gap) })
          : collects && whole
            ? money(toCollect)
            : ''}
      </span>
      <IconChevronRight size={icons.button} aria-hidden />
    </Link>
  );
  return (
    <CardFrame label={driver.name}>
      <div className={classes.head}>
        <PersonAvatar
          name={driver.name}
          letters={avatarLetters(driver.name)}
          slot={slot}
          place="list"
        />
        <div className={classes.who}>
          <h3 className={classes.name}>
            <PersonName quiet name={driver.name} to={user && staffPathFor(user, driver.id)} />
          </h3>
          {wide && whole && (
            <span className={classes.count}>
              {t('orders.notesOfDone', { n: count, done: delivered })}
            </span>
          )}
        </div>
        {!wide && whole && (
          <span className={classes.count}>{t('orders.notesOf', { n: count })}</span>
        )}
        {wide && close}
        {acts.length > 1 && (
          <ActionMenu label={t('parts.rowActs', { name: driver.name })} acts={acts} />
        )}
      </div>
      {acts.length === 1 && (
        <div className={classes.act}>
          <LeadingLine onClick={acts[0].onClick}>{acts[0].label}</LeadingLine>
        </div>
      )}
      {line}
      {!wide && close}
      {wide ? (
        <div className={classes.table}>
          <DeliveryTable
            pills
            user={user}
            requests={notes}
            word={word}
            colour={colour}
            icon={icon}
            today={today}
            cells={cells}
            label={driver.name}
            onQuick={onQuick}
            stops={stops}
          />
        </div>
      ) : (
        notes.map((note) => {
          const slot = stops?.slot(note);
          return (
            <Link
              key={note.id}
              to={deliveryPath(note)}
              className={classes.row}
              data-stop={slot ? '' : undefined}
              data-note={stops ? note.id : undefined}
            >
              {slot && (
                <span className={classes.stop}>
                  <StopNumber n={slot.n} />
                </span>
              )}
              <span className={classes.customer}>{note.customer.name}</span>
              <span className={classes.number}>
                {isLate(note, today) && <NoteMark kind="late" />}
                {isUrgent(note) && <NoteMark kind="urgent" />}
                <span className={classes.code}>{note.number}</span>
                {stops?.noPlace(note) && <span className={classes.code}>{t('stops.noPlace')}</span>}
                {stops?.notYet(note) && <span className={classes.code}>{t('stops.notYet')}</span>}
              </span>
              {collects && toCollectShown(note) !== undefined && (
                <span className={classes.total}>{collectWords(toCollectShown(note))}</span>
              )}
              <span className={classes.state}>
                <StatusBadge
                  size="sm"
                  status={note.state}
                  word={word(note)}
                  stepColour={colour(note)}
                  stepIcon={icon(note)}
                />
              </span>
            </Link>
          );
        })
      )}
    </CardFrame>
  );
}
