import { type FlowColour, TOTAL_MAX } from '@credo/shared';
import { Button, Modal, NumberInput } from '@mantine/core';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCheck,
  IconMenu2,
  IconLock,
  IconMinus,
  IconPlus,
} from '@tabler/icons-react';
import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BottomSheet } from '../components/atoms/BottomSheet';
import { BottomBar } from '../components/organisms/BottomBar';
import { flowTone, PHONE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { marksOf, useMoney } from '../number';
import classes from './DayClose.module.css';

/** The ground, edge and ink of a status colour, as the variables the stylesheet reads. */
const toneOf = (colour: FlowColour): CSSProperties => {
  const values = flowTone(colour)!;
  return {
    '--tone-bg': values.tint,
    '--tone-edge': values.border,
    '--tone-ink': values.text,
  } as CSSProperties;
};

/** What the cash says against the sum to collect: none typed yet, exact, short or over, in the tone and the icon the memo gives each. */
function useGapLook(gap: number | null) {
  const { t } = useTranslation();
  const money = useMoney();
  if (gap === null)
    return {
      kind: 'empty',
      style: {},
      icon: IconMenu2,
      words: t('reconcile.gapEmpty'),
      amount: '',
    };
  if (gap === 0)
    return {
      kind: 'exact',
      style: toneOf('success'),
      icon: IconCheck,
      words: t('reconcile.gapExact'),
      amount: '',
    };
  return gap < 0
    ? {
        kind: 'short',
        style: toneOf('danger'),
        icon: IconMinus,
        words: t('reconcile.gapShortLabel'),
        amount: money(-gap),
      }
    : {
        kind: 'over',
        style: toneOf('hue-6'),
        icon: IconPlus,
        words: t('reconcile.gapOverLabel'),
        amount: money(gap),
      };
}

/** The page's head: "Đối soát" over the driver and the day (the driver's name in the company's colour). */
export function DayHead({ title, name, day }: { title: string; name: string; day: string }) {
  const { t } = useTranslation();
  return (
    <div className={classes.head}>
      <h1 className={classes.title}>{title}</h1>
      <p className={classes.sub}>
        <span className={classes.name}>{name}</span> · {t('orders.forDay', { day })}
      </p>
    </div>
  );
}

/** The box a closed day starts with: the lock, "Đã chốt sổ" and who closed it and when. */
export function ClosedBox({ title, text }: { title: string; text: string }) {
  return (
    <div className={classes.closed} style={toneOf('success')} role="status">
      <IconLock size={22} aria-hidden />
      <div>
        <div className={classes.closedTitle}>{title}</div>
        <div>{text}</div>
      </div>
    </div>
  );
}

/** The gap between the cash and the sum to collect, drawn in its colour; it is on the page from the start and speaks as it changes. */
export function GapBox({ gap }: { gap: number | null }) {
  const look = useGapLook(gap);
  const Icon = look.icon;
  return (
    <div className={classes.gap} data-gap={look.kind} style={look.style} role="status">
      <span className={classes.gapIcon}>
        <Icon size={22} aria-hidden />
      </span>
      <span className={classes.gapLabel}>{look.words}</span>
      {look.amount !== '' && <span className={classes.gapAmount}>{look.amount}</span>}
    </div>
  );
}

/** The money card: the sum to collect, the cash box (dots as thousands, the numeric keyboard; the amount as text once the day is closed) and the gap under it, worked out on every keystroke. */
export function MoneyCard({
  count,
  toCollect,
  cash,
  onCash,
  readOnly,
  closed,
  gap,
  children,
}: {
  count: number;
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
        <div>
          <div className={classes.label}>{t('reconcile.collect')}</div>
          <div className={classes.small}>{t('reconcile.totalNotes', { n: count })}</div>
        </div>
        <div className={classes.amount}>{money(toCollect)}</div>
      </div>
      <div className={classes.line} />
      {closed ? (
        <>
          <div className={classes.label}>{t('reconcile.cash')}</div>
          <div className={classes.closedCash}>{money(closed.handedIn)}</div>
        </>
      ) : (
        <>
          <NumberInput
            label={t('reconcile.cash')}
            classNames={{ label: classes.label, input: classes.cash, description: classes.small }}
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
          <p className={`${classes.small} ${classes.help}`}>{t('reconcile.wholeDong')}</p>
        </>
      )}
      <GapBox gap={gap} />
      {children}
    </div>
  );
}

/** One request of a card of the close: its customer over its number, and what stands at the right (the sum, or the badge); the row opens the delivery note. */
export type NoteRow = { key: string; name: string; number: string; to: string; right: ReactNode };

/** A card of delivery notes: a head with its count (and a grey word at the right, the red line under it where it has one) and a row each, 56 high at least. */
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
  return (
    <BottomBar>
      <Link to={back} className={classes.back} aria-label={backLabel}>
        <IconArrowLeft size={22} aria-hidden />
      </Link>
      {onClose === null ? (
        <span aria-hidden />
      ) : (
        <Button
          className={classes.barMain}
          leftSection={<IconLock size={20} aria-hidden />}
          disabled={off}
          onClick={onClose}
        >
          {words}
        </Button>
      )}
    </BottomBar>
  );
}

/** The close's press under the money card, from 768. */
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
    <Button
      className={classes.barMain}
      mt="md"
      fullWidth
      leftSection={<IconLock size={20} aria-hidden />}
      disabled={off}
      onClick={onClose}
    >
      {words}
    </Button>
  );
}

/** What the confirm says: the two sums and the gap in its colours, the note of the waiting notes that will be cancelled, and the two presses of equal size. */
function ConfirmBody({
  toCollect,
  handedIn,
  waiting,
  busy,
  onKeep,
  onConfirm,
}: {
  toCollect: number;
  handedIn: number;
  waiting: number;
  busy: boolean;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const look = useGapLook(handedIn - toCollect);
  return (
    <div>
      <div className={classes.sums}>
        <div className={classes.sum}>
          <span>{t('reconcile.collect')}</span>
          <span className={classes.sumAmount}>{money(toCollect)}</span>
        </div>
        <div className={classes.sum}>
          <span>{t('reconcile.handedShort')}</span>
          <span className={classes.sumAmount}>{money(handedIn)}</span>
        </div>
        <div className={`${classes.sum} ${classes.sumGap}`} style={look.style}>
          <span>{look.words}</span>
          {look.amount !== '' && <span className={classes.sumAmount}>{look.amount}</span>}
        </div>
      </div>
      <div className={classes.warn} style={toneOf('warning')} role="note">
        <IconAlertTriangle size={22} aria-hidden style={{ flex: 'none' }} />
        <span>
          {waiting > 0 && <b>{t('reconcile.cancelWarn', { count: waiting })} </b>}
          {waiting > 0 && `${t('reconcile.reorder')} `}
          {t('reconcile.lockedAfter')}
        </span>
      </div>
      <div className={classes.buttons}>
        <Button className={classes.keep} variant="default" onClick={onKeep} disabled={busy}>
          {t('reconcile.keepOpen')}
        </Button>
        <Button loading={busy} onClick={onConfirm}>
          {t('reconcile.closeConfirm')}
        </Button>
      </div>
    </div>
  );
}

/** The close's confirm: a bottom sheet on a phone, a centred `sm` window from 768; it opens with nothing of its own pressed ("Chốt sổ" is never the one in focus). */
export function DayConfirm({
  opened,
  onClose,
  title,
  ...body
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
} & Omit<Parameters<typeof ConfirmBody>[0], 'onKeep'>) {
  const phone = useMatches(null, PHONE_QUERY);
  if (phone)
    return (
      <BottomSheet opened={opened} onClose={onClose} title={title}>
        <div style={{ padding: '0 16px 16px' }}>
          <ConfirmBody {...body} onKeep={onClose} />
        </div>
      </BottomSheet>
    );
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      size="sm"
      centered
      title={title}
      styles={{ inner: { insetInlineStart: 0 } }}
    >
      <ConfirmBody {...body} onKeep={onClose} />
    </Modal>
  );
}

/** The page's two columns from 768 (the money card and the close at the left, held in view; the lists at the right), one column on a phone. */
export function DayLayout({ side, main }: { side: ReactNode; main: ReactNode }) {
  return (
    <div className={classes.page}>
      <div className={classes.side}>{side}</div>
      <div className={classes.main}>{main}</div>
    </div>
  );
}
