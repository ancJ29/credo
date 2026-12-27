import { type DeliveryRequest, type Language } from '@credo/shared';
import { Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { timeOn } from '../day';
import { isLate } from '../deliveryMarks';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import type { PageProps } from '../page';
import { mayArrangeHere } from '../sees';
import type { Stops } from '../stops';
import { useArrange } from './ArrangePress';
import classes from './RoundLine.module.css';
import { RoundWindow } from './RoundWindow';

/** Goes to a note's row, which is marked with `data-note`, and puts the focus on it. */
function show(id: string) {
  const row = document.querySelector<HTMLElement>(`[data-note="${id}"]`);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView?.({ block: 'center' });
}

/**
 * The line of one driver's day, at the top of their card: when and by whom it was arranged (or that it was not, to
 * whoever may arrange it), how many of its notes have no point, leading to the first of them drawn, "Xếp tay", which
 * opens the window, and, given `press`, the arranging of this driver's day. Nothing for a day with no waiting note.
 * Until every day is read (`whole`) it says no count and offers no act.
 */
export function RoundLine({
  page,
  stops,
  driver,
  day,
  notes,
  drawn,
  whole,
  press = false,
  main = true,
  filtered = false,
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
  press?: boolean;
  /** The press may be the filled one. */
  main?: boolean;
  /** The list is narrowed: the press would arrange notes not in view. */
  filtered?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const arrange = useArrange(page, {
    stops,
    day,
    drivers: [{ ...driver, notes }],
    driver: driver.id,
    on: press && whole && !filtered,
    main,
  });
  const today = page.today();
  const waiting = notes.filter((note) => note.state === 'waiting' && !isLate(note, today));
  if (waiting.length === 0) return null;
  const may = mayArrangeHere(page.user, driver.id);
  const order = stops.orderOf(driver.id, day);
  // Said only of orders that were read: until then, and where the read failed, the day is neither.
  const fact =
    stops.status !== 'ready'
      ? undefined
      : order
        ? t(order.hand ? 'stops.byHandAt' : 'stops.arrangedAt', {
            time: timeOn(order.at, day, i18n.language as Language),
            name: order.by.name,
          })
        : may
          ? t('stops.notArranged')
          : undefined;
  const lost = whole ? waiting.filter((note) => stops.noPlace(note)).length : 0;
  const first = drawn.find((note) => stops.noPlace(note));
  const hand = may && whole && stops.status !== 'loading' && (
    <ActionButton meaning="other" onClick={() => setOpen(true)}>
      {t('stops.byHand')}
    </ActionButton>
  );
  if (fact === undefined && lost === 0 && !hand) return null;
  const count = t(lost === 1 ? 'stops.noPlaceCountOne' : 'stops.noPlaceCount', { n: lost });
  return (
    <div className={classes.line}>
      {(fact !== undefined || (!press && hand)) && (
        <div className={classes.top}>
          <Text {...TYPE.caption} className={classes.fact}>
            {fact}
          </Text>
          {!press && hand && <div className={classes.hand}>{hand}</div>}
        </div>
      )}
      {lost > 0 &&
        (first ? (
          <UnstyledButton className={classes.lost} onClick={() => show(first.id)}>
            <span>{count}</span>
            <IconChevronRight size={ICON_SIZES.button} aria-hidden />
          </UnstyledButton>
        ) : (
          <Text {...TYPE.caption}>{count}</Text>
        ))}
      {press && (arrange.press || hand) && (
        <div className={classes.presses}>
          {arrange.press}
          {hand && <div className={classes.hand}>{hand}</div>}
        </div>
      )}
      {arrange.says}
      {open && (
        // The window stands over the page and takes no room in the line.
        <div className={classes.apart}>
          <RoundWindow
            page={page}
            driver={driver}
            day={day}
            notes={notes}
            order={order}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
