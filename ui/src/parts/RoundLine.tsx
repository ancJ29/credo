import { type DeliveryRequest, type Language, mayArrange } from '@credo/shared';
import { Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { timeOn } from '../day';
import { isLate } from '../deliveryMarks';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import type { PageProps } from '../page';
import { draftKey, toSort } from '../roundDraft';
import type { Stops } from '../stops';
import classes from './RoundLine.module.css';

/** A line of words that leads somewhere, a chevron after them, a thumb's height. */
export function LeadingLine({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <UnstyledButton className={classes.lead} onClick={onClick}>
      <span>{children}</span>
      <IconChevronRight size={ICON_SIZES.button} aria-hidden />
    </UnstyledButton>
  );
}

/** Goes to a note's row, which is marked with `data-note`, and puts the focus on it. */
function show(id: string) {
  const row = document.querySelector<HTMLElement>(`[data-note="${id}"]`);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView?.({ block: 'center' });
}

/**
 * The line of one driver's day, at the top of their card: when and by whom it was arranged (or, on the office's card,
 * that it was not, to whoever may sort), both only from two waiting notes, and how many of its notes have no point, leading to the first of them drawn.
 * Nothing for a day with no waiting note. Until every day is read (`whole`) it says no count.
 */
export function RoundLine({
  page,
  stops,
  driver,
  day,
  notes,
  drawn,
  whole,
  office = false,
}: {
  page: PageProps;
  stops: Stops;
  driver: { id: string; name: string };
  day: string;
  /** Every note of that driver and day, whatever its state; never a tab's or a filter's. */
  notes: readonly DeliveryRequest[];
  /** The rows of the card, in the order drawn. */
  drawn: readonly DeliveryRequest[];
  whole: boolean;
  /** The card is the office's. */
  office?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const today = page.today();
  const waiting = notes.filter((note) => note.state === 'waiting' && !isLate(note, today));
  if (waiting.length === 0) return null;
  const order = stops.orderOf(driver.id, day);
  // Said only of a day with something to sort, and of orders that were read: until then, and where the read failed,
  // the day is neither.
  const fact =
    stops.status !== 'ready' || !toSort(notes, today).has(draftKey(driver.id, day))
      ? undefined
      : order
        ? t(order.hand ? 'stops.byHandAt' : 'stops.arrangedAt', {
            time: timeOn(order.at, day, i18n.language as Language),
            name: order.by.name,
          })
        : office && mayArrange(page.user)
          ? t('stops.notArranged')
          : undefined;
  const lost = whole ? waiting.filter((note) => stops.noPlace(note)).length : 0;
  const first = drawn.find((note) => stops.noPlace(note));
  if (fact === undefined && lost === 0) return null;
  const count = t(lost === 1 ? 'stops.noPlaceCountOne' : 'stops.noPlaceCount', { n: lost });
  return (
    <div className={classes.line}>
      {fact !== undefined && (
        <Text {...TYPE.caption} className={classes.fact}>
          {fact}
        </Text>
      )}
      {lost > 0 &&
        (first ? (
          <LeadingLine onClick={() => show(first.id)}>{count}</LeadingLine>
        ) : (
          <Text {...TYPE.caption}>{count}</Text>
        ))}
    </div>
  );
}
