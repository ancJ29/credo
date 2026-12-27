import { type DeliveryRequest, pointOf } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconArrowsSort } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { isLate } from '../deliveryMarks';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import type { PageProps } from '../page';
import { mayArrangeHere } from '../sees';
import type { Stops } from '../stops';
import { useSave } from '../useSave';
import { usePhone } from '../usePhone';
import { StepSays } from './StepSays';
import classes from './ArrangePress.module.css';

/** A driver with their notes of one day, all of them: never a tab's or a filter's. */
export type ArrangedDriver = {
  id: string;
  name: string;
  notes: readonly DeliveryRequest[];
};

/**
 * The press that arranges a day, of one driver (`driver`) or of every driver. `press` is the button, or, where no
 * waiting note has a point, the sentence that says so; none where there is nothing to arrange, the person may not, or
 * `on` is off (a narrowed list, a day not read whole). It is filled while a driver's day it would arrange has no order
 * (and `main`). `says` is what the press came to and the question asked over orders made by hand: the page draws it
 * whatever `press` is, so a turn of the tablet keeps both.
 */
export function useArrange(
  page: PageProps,
  {
    stops,
    day,
    drivers,
    driver,
    on,
    main = true,
  }: {
    stops: Stops | null;
    day: string;
    drivers: readonly ArrangedDriver[];
    driver?: string | undefined;
    on: boolean;
    main?: boolean;
  },
): { press: ReactNode; says: ReactNode } {
  const { t } = useTranslation();
  const phone = usePhone();
  const saving = useSave<never>(page);
  const [asked, setAsked] = useState<readonly { at: number; name: string }[] | null>(null);
  // What a press came to is said under the day it was made on, never under another the page moves to.
  const [pressedOn, setPressedOn] = useState<string>();
  const today = page.today();
  const waiting = drivers.map((one) => ({
    ...one,
    notes: one.notes.filter(
      (note) => note.day === day && note.state === 'waiting' && !isLate(note, today),
    ),
  }));
  // A driver with no pinned waiting note is left as they stand.
  const targets = waiting.filter((one) =>
    one.notes.some((note) => pointOf(note.customer.extra) !== undefined),
  );
  const orders = targets.map((one) => ({ name: one.name, order: stops?.orderOf(one.id, day) }));
  const arranged = orders.every(({ order }) => order !== undefined);
  const byHand = orders.flatMap(({ name, order }) => (order?.hand ? [{ at: order.at, name }] : []));
  const shown =
    on &&
    stops !== null &&
    stops.status !== 'loading' &&
    mayArrangeHere(page.user, driver) &&
    waiting.some((one) => one.notes.length > 0);

  const arrange = (over: number[]) => {
    setAsked(null);
    setPressedOn(day);
    void saving.run(() =>
      page.api.arrangeRound(day, { ...(driver === undefined ? {} : { driver }), over }),
    );
  };

  const press = !shown ? null : targets.length === 0 ? (
    <Text {...TYPE.caption}>{t('stops.nothingToArrange')}</Text>
  ) : (
    <ActionButton
      meaning={main && !arranged ? 'main' : 'other'}
      icon={<IconArrowsSort size={ICON_SIZES.button} aria-hidden />}
      wide={phone && driver === undefined}
      busy={saving.busy}
      onClick={() => (byHand.length > 0 ? setAsked(byHand) : arrange([]))}
    >
      {t(arranged ? 'stops.arrangeAgain' : 'stops.arrange')}
    </ActionButton>
  );
  const { outcome } = saving;
  const says = asked ? (
    // The question stands over the page and takes no room in its column: out of the flow, so no gap opens for it.
    <div className={classes.apart}>
      <Dialog
        opened
        sheet
        onClose={() => setAsked(null)}
        title={t('stops.askTitle')}
        acts={{
          main: { label: t('stops.again'), onClick: () => arrange(asked.map(({ at }) => at)) },
          others: [{ label: t('stops.keep'), onClick: () => setAsked(null) }],
          danger: true,
        }}
        confirm={{
          tone: 'danger',
          icon: <IconArrowsSort size={ICON_SIZES.mark} />,
          lines: [t('stops.askLost', { names: asked.map(({ name }) => name).join(', ') })],
        }}
      />
    </div>
  ) : outcome === null || pressedOn !== day ? null : (
    <Stack gap={0}>
      {outcome.kind === 'conflict' ? (
        // The orders were read again by the call, so there is nothing for a press to show.
        <FormMessage reveal kind="warning">
          {t('stops.changed')}
        </FormMessage>
      ) : (
        <StepSays save={saving} failed={t('stops.failed')} forbidden={t('stops.forbidden')} />
      )}
    </Stack>
  );
  return { press, says };
}
