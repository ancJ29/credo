import {
  dayCopy,
  type DeliveryDoc,
  type Language,
  madeOn,
  orderDayOf,
  sendableDays,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { putDelivery, putDoc } from '../copies';
import { shownDay } from '../day';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { MovePanel } from './OrderParts';
import { StepSays } from './StepSays';

/**
 * The change of a waiting delivery's day, on its own page and on its order's: `box` is the day's card with its press,
 * `says` what the last press left (the day moved to, or why not). The delivery's driver is told by the mark the move
 * leaves. The state is held where this is called, so that a page that draws the two apart, or draws them again at
 * another width, keeps them. `onTheirs` shows their newer delivery, and the message goes with the press. Given `bare`,
 * the box has no card and no heading.
 */
export function useDayMove(
  page: PageProps,
  doc: DeliveryDoc | null,
  onTheirs: (current: DeliveryDoc) => void,
  bare?: boolean,
) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const client = useQueryClient();
  const moving = useSave<DeliveryDoc>(page);
  const [picked, setPicked] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ day: string; v: string } | null>(null);
  // said of the note as that move left it alone: any later act on it saves a new version
  const movedTo = moved && moved.v === doc?.v ? moved.day : null;
  const move = async ({ record, v }: DeliveryDoc, day: string) => {
    setMoved(null);
    const result = await moving.run(() => page.api.moveDelivery(record.id, { version: v, day }));
    if (result) {
      putDelivery(client, result.doc);
      setPicked(null);
      setMoved({ day: result.doc.record.day, v: result.doc.v });
    }
  };
  const box = () => {
    if (doc === null) return null;
    const { record } = doc;
    const { first, last } = sendableDays(orderDayOf(record.order), madeOn(record.id) as string);
    return (
      <MovePanel
        title={t('orders.moveDay')}
        bare={bare}
        label={t('orders.moveDayLabel')}
        minDay={first}
        maxDay={last}
        current={record.day}
        day={picked ?? record.day}
        busy={moving.busy}
        onDay={setPicked}
        onMove={(day) => void move(doc, day)}
      />
    );
  };
  return {
    box: box(),
    says: (
      <>
        {movedTo !== null && (
          <FormMessage kind="success">
            {t('orders.dayMoved', { day: shownDay(movedTo, language) })}
          </FormMessage>
        )}
        <StepSays
          save={moving}
          failed={t('orders.moveFailed')}
          forbidden={t('orders.moveForbidden')}
          onTheirs={onTheirs}
        />
      </>
    ),
    clear: moving.clear,
  };
}

/** The same, the messages over the box: the window of an order's page, whose title says the act. */
export function DeliveryDayMove({ page, doc }: { page: PageProps; doc: DeliveryDoc }) {
  const client = useQueryClient();
  const { says, box } = useDayMove(
    page,
    doc,
    (current) =>
      putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current),
    true,
  );
  return (
    <>
      {says}
      {box}
    </>
  );
}
