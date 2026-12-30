import {
  can,
  type DeliveryDoc,
  type Language,
  madeOn,
  orderDayOf,
  sendableDays,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { FormMessage } from '../components/molecules/FormMessage';
import { putDelivery } from '../copies';
import { shownDay } from '../day';
import { WIDTHS } from '../design-system/tokens';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { useOpenedOn } from '../useOpenedOn';
import { DayPick } from './DayPick';
import { StepSays } from './StepSays';

/**
 * The change of a waiting delivery's day, on its own page and on its order's, in a small window, for whoever may edit
 * orders: `ask` opens it (none where it may not be pressed), `window` is the window while it is open (the day's box with
 * the day it has now, "Hủy" and "Lưu", the refusal of the last press inside it) and `says` is what the page says once
 * the day moved. The delivery's driver is told by the mark the move leaves. The state is held where this is called, so
 * that a page that draws again at another width keeps it. `onTheirs` shows their newer delivery, and the message goes
 * with the press.
 */
export function useDayMove(
  page: PageProps,
  doc: DeliveryDoc | null,
  onTheirs: (current: DeliveryDoc) => void,
) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const client = useQueryClient();
  const moving = useSave<DeliveryDoc>(page);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ day: string; v: string } | null>(null);
  const may = doc?.record.state === 'waiting' && can(page.user, 'orders.canEdit');
  // said of the note as that move left it alone: any later act on it saves a new version
  const movedTo = moved && moved.v === doc?.v ? moved.day : null;
  const read = ({ v, record }: DeliveryDoc) => ({ v, values: { day: record.day } });
  const opened = useOpenedOn(open && doc ? read(doc) : null, picked === null ? [] : ['day']);
  // what was chosen and what the last press said go with the window, at its opening as at its closing
  const show = (next: boolean) => {
    setPicked(null);
    moving.clear();
    setOpen(next);
  };
  const move = async ({ record }: DeliveryDoc, day: string) => {
    setMoved(null);
    const result = await moving.run(() =>
      page.api.moveDelivery(record.id, { version: opened.v, day }),
    );
    if (result) {
      putDelivery(client, result.doc);
      setMoved({ day: result.doc.record.day, v: result.doc.v });
      show(false);
    }
  };
  const drawn = () => {
    if (!open || doc === null || !may) return null;
    const { record } = doc;
    const { first, last } = sendableDays(orderDayOf(record.order), madeOn(record.id) as string);
    const day = picked ?? record.day;
    const offered = day !== '' && day !== record.day && day >= first && day <= last;
    return (
      // quiet: the box's calendar opens at a press, never by the window's own focus
      <Dialog
        opened
        sheet
        quiet
        onClose={() => show(false)}
        title={t('orders.moveDay')}
        acts={{
          main: {
            label: t('parts.save'),
            // the box's Enter submits the window, whatever the press says
            onClick: () => {
              if (offered) void move(doc, day);
            },
            busy: moving.busy,
            disabled: !offered,
          },
          others: [{ label: t('parts.cancel'), onClick: () => show(false) }],
        }}
      >
        <DayPick
          offer="delivery"
          label={t('orders.moveDayLabel')}
          w="100%"
          maw={WIDTHS.field}
          minDate={first}
          maxDate={last}
          value={day || null}
          onChange={(next) => setPicked(next ?? '')}
        />
        <StepSays
          save={moving}
          failed={t('orders.moveFailed')}
          forbidden={t('orders.moveForbidden')}
          onTheirs={(current) => {
            opened.shown(read(current));
            onTheirs(current);
          }}
        />
      </Dialog>
    );
  };
  return {
    ask: may ? () => show(true) : undefined,
    window: drawn(),
    says: movedTo !== null && (
      <FormMessage kind="success">
        {t('orders.dayMoved', { day: shownDay(movedTo, language) })}
      </FormMessage>
    ),
    clear: moving.clear,
  };
}
