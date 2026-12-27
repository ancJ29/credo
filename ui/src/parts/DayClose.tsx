import { handedInSchema, TOTAL_MAX } from '@credo/shared';
import { NumberInput } from '@mantine/core';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCheck,
  IconMenu2,
  IconLock,
  IconMinus,
  IconPlus,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { BarPress } from '../components/atoms/BarPress';
import { ToneFrame } from '../components/atoms/ToneFrame';
import { BottomBar } from '../components/organisms/BottomBar';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import { useIconSizes } from '../iconSizes';
import { marksOf, useMoney } from '../number';
import classes from './DayClose.module.css';

/** What the cash says against the sum to collect: none typed yet, exact, short or over, in the tone and the icon the memo gives each. */
function useGapLook(gap: number | null) {
  const { t } = useTranslation();
  const money = useMoney();
  if (gap === null)
    return {
      kind: 'empty',
      icon: IconMenu2,
      words: t('reconcile.gapEmpty'),
      amount: '',
    };
  if (gap === 0)
    return {
      kind: 'exact',
      colour: 'success' as const,
      icon: IconCheck,
      words: t('reconcile.gapExact'),
      amount: '',
    };
  return gap < 0
    ? {
        kind: 'short',
        colour: 'danger' as const,
        icon: IconMinus,
        words: t('reconcile.gapShortLabel'),
        amount: money(-gap),
      }
    : {
        kind: 'over',
        colour: 'hue-6' as const,
        icon: IconPlus,
        words: t('reconcile.gapOverLabel'),
        amount: money(gap),
      };
}

/** The box a closed day starts with: the lock, "Đã chốt sổ" and who closed it and when. */
export function ClosedBox({
  title,
  text,
  recorded,
}: {
  title: string;
  text: ReactNode;
  /** What the close recorded of the cash, one line; none where it says nothing of it. */
  recorded?: string;
}) {
  const icons = useIconSizes();
  return (
    <ToneFrame tone="success" className={classes.closed} role="status">
      <IconLock size={icons.bar} aria-hidden />
      <div>
        <div className={classes.closedTitle}>{title}</div>
        <div>{text}</div>
        {recorded !== undefined && <div>{recorded}</div>}
      </div>
    </ToneFrame>
  );
}

/** The gap between the cash and the sum to collect, drawn in its colour; it is on the page from the start and speaks as it changes. */
function GapBox({ gap }: { gap: number | null }) {
  const look = useGapLook(gap);
  const icons = useIconSizes();
  const Icon = look.icon;
  return (
    <ToneFrame
      tone={look.colour}
      className={classes.gap}
      data={{ 'data-gap': look.kind }}
      role="status"
    >
      <span className={classes.gapIcon}>
        <Icon size={icons.bar} aria-hidden />
      </span>
      <span className={classes.gapLabel}>{look.words}</span>
      {look.amount !== '' && <span className={classes.gapAmount}>{look.amount}</span>}
    </ToneFrame>
  );
}

/** The money card: the sum to collect, the cash box (dots as thousands, the numeric keyboard; the amount as text once the day is closed) and the gap under it, worked out on every keystroke. */
export function MoneyCard({
  toCollect,
  cash,
  onCash,
  readOnly,
  closed,
  gap,
  children,
}: {
  toCollect: number;
  cash: number | '';
  onCash: (value: number | '') => void;
  readOnly: boolean;
  /** The day is closed: the cash is drawn as text, no box. */
  closed: { handedIn: number } | null;
  gap: number | null;
  /** What follows the gap inside the card (a message, the close's press on a wide screen). */
  children?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const marks = marksOf(i18n.language);
  const unit = t('orders.money', { amount: '' });
  return (
    <div className={`${classes.card} ${classes.money}`}>
      <div className={classes.moneyHead}>
        <div className={classes.label}>{t('reconcile.collect')}</div>
        <div className={classes.amount}>{money(toCollect)}</div>
      </div>
      <div className={classes.line} />
      {closed ? (
        <>
          <div className={classes.label}>{t('reconcile.cash')}</div>
          <div className={classes.closedCash}>{money(closed.handedIn)}</div>
        </>
      ) : (
        <NumberInput
          label={t('reconcile.cash')}
          classNames={{ label: classes.label, input: classes.cash }}
          mb="sm"
          // the rule is said once it is broken
          error={
            cash !== '' && !handedInSchema.safeParse(cash).success
              ? t('reconcile.wholeDong')
              : undefined
          }
          allowDecimal={false}
          allowNegative={false}
          thousandSeparator={marks.group}
          decimalSeparator={marks.decimal}
          min={0}
          max={TOTAL_MAX}
          suffix={unit}
          placeholder={`0${unit}`}
          inputMode="numeric"
          hideControls
          readOnly={readOnly}
          value={cash}
          onChange={(value) => onCash(typeof value === 'number' ? value : '')}
        />
      )}
      <GapBox gap={gap} />
      {children}
    </div>
  );
}

/** One request of a card of the close: its customer over its number, and what stands at the right (the sum, or the badge); the row opens the delivery note. */
export type NoteRow = { key: string; name: string; number: string; to: string; right: ReactNode };

/** A card of delivery notes: a head with its count (and a grey word at the right, the red line under it where it has one) and a row each, never lower than its least height. */
export function NoteCard({
  title,
  aside,
  line,
  rows,
}: {
  title: string;
  aside?: string;
  line?: string;
  rows: NoteRow[];
}) {
  return (
    <section className={classes.card}>
      <div className={classes.listHead}>
        <span>
          {title}
          {line !== undefined && <span className={classes.listLine}>{line}</span>}
        </span>
        {aside !== undefined && <span className={classes.listCols}>{aside}</span>}
      </div>
      {rows.map((row) => (
        <Link key={row.key} to={row.to} className={classes.row}>
          <span className={classes.who}>
            <span className={classes.customer}>{row.name}</span>
            <span className={classes.number}>{row.number}</span>
          </span>
          <span className={classes.right}>{row.right}</span>
        </Link>
      ))}
    </section>
  );
}

/** The close's main press: the lock before "Chốt sổ ngày", off until a sum is typed. */
function CloseButton({
  off,
  onClose,
  words,
}: {
  off: boolean;
  onClose: () => void;
  words: string;
}) {
  return (
    <ActionButton
      meaning="main"
      wide
      icon={<IconLock size={ICON_SIZES.button} aria-hidden />}
      disabled={off}
      onClick={onClose}
    >
      {words}
    </ActionButton>
  );
}

/** The close's press on a phone, fixed at the foot: the way back (a square) and "Chốt sổ ngày", off until a sum is typed. A closed day has the way back alone. */
export function DayBar({
  back,
  backLabel,
  onClose,
  off,
  words,
}: {
  back: string;
  backLabel: string;
  /** None: the day is closed and the bar holds the way back alone. */
  onClose: (() => void) | null;
  off: boolean;
  words: string;
}) {
  const icons = useIconSizes();
  return (
    <BottomBar>
      <Link to={back} className={classes.back} aria-label={backLabel}>
        <IconArrowLeft size={icons.bar} aria-hidden />
      </Link>
      {onClose === null ? (
        <span aria-hidden />
      ) : (
        <BarPress
          tone="main"
          icon={<IconLock size={icons.bar} aria-hidden />}
          disabled={off}
          onClick={onClose}
        >
          {words}
        </BarPress>
      )}
    </BottomBar>
  );
}

/** The close's press under the money card, from a tablet up. */
export function DayPress({
  off,
  onClose,
  words,
}: {
  off: boolean;
  onClose: () => void;
  words: string;
}) {
  return (
    <div className={classes.press}>
      <CloseButton off={off} onClose={onClose} words={words} />
    </div>
  );
}

/** The close's confirm: a bottom sheet on a phone, a centred window from a tablet up (`Dialog`); it opens with nothing of its own pressed ("Chốt sổ" is never the one in focus). It says the two sums and the gap in its colours, the note of the waiting notes that will be cancelled, and the two presses. */
export function DayConfirm({
  opened,
  onClose,
  title,
  subject,
  toCollect,
  handedIn,
  waiting,
  busy,
  onConfirm,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  /** The day being closed, under the question: it cannot be changed after. */
  subject?: string;
  /** None, with the cash, for a day with no money to collect: no sums are drawn. */
  toCollect?: number;
  handedIn?: number;
  waiting: number;
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const icons = useIconSizes();
  const look = useGapLook(
    handedIn === undefined || toCollect === undefined ? null : handedIn - toCollect,
  );
  return (
    <Dialog
      opened={opened}
      onClose={onClose}
      title={title}
      subject={subject}
      sheet
      quiet
      acts={{
        main: { label: t('reconcile.closeConfirm'), onClick: onConfirm, busy },
        others: [{ label: t('reconcile.keepOpen'), onClick: onClose, disabled: busy }],
      }}
    >
      {handedIn !== undefined && toCollect !== undefined && (
        <div className={classes.sums}>
          <div className={classes.sum}>
            <span>{t('reconcile.collect')}</span>
            <span className={classes.sumAmount}>{money(toCollect)}</span>
          </div>
          <div className={classes.sum}>
            <span>{t('reconcile.handedShort')}</span>
            <span className={classes.sumAmount}>{money(handedIn)}</span>
          </div>
          <ToneFrame tone={look.colour} className={`${classes.sum} ${classes.sumGap}`}>
            <span>{look.words}</span>
            {look.amount !== '' && <span className={classes.sumAmount}>{look.amount}</span>}
          </ToneFrame>
        </div>
      )}
      <ToneFrame tone="warning" className={classes.warn} role="note">
        <IconAlertTriangle size={icons.bar} aria-hidden />
        <span>
          {waiting > 0 && <b>{t('reconcile.cancelWarn', { count: waiting })} </b>}
          {t('reconcile.lockedAfter')}
        </span>
      </ToneFrame>
    </Dialog>
  );
}

/** The page's two columns from a tablet up (the money card and the close at the left, held in view; the lists at the right), one column on a phone. */
export function DayLayout({ side, main }: { side: ReactNode; main: ReactNode }) {
  return (
    <div className={classes.page}>
      <div className={classes.side}>{side}</div>
      <div className={classes.main}>{main}</div>
    </div>
  );
}
