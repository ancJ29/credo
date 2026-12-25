import {
  awaitsOffice,
  awaitsOutside,
  CARRIER_CODE_MAX,
  CARRIER_MAX,
  mayGoOutside,
  officeDelivers,
  type OrderDoc,
  type Outside,
  type SavedOrder,
} from '@credo/shared';
import { Radio, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { useFlow, usePressActs } from '../flow';
import type { PageProps } from '../page';
import { usePresses } from '../presses';
import { type Outcome, useSave } from '../useSave';
import { StepSays } from './StepSays';

/** The window of "Giao ngoài": how the order leaves with no company delivery, none chosen first (the counter finishes the order with no way back, so a slip never finishes one); for a carrier its name and, if it has one, its code. */
function OutsideDialog({
  doc,
  ways,
  forbidden,
  busy,
  outcome,
  onSend,
  onTheirs,
  onClose,
}: {
  doc: OrderDoc;
  /** The ways this person may press. */
  ways: { counter: boolean; carrier: boolean };
  forbidden: string;
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  onSend: (outside: Outside) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [how, setHow] = useState('');
  const [carrier, setCarrier] = useState('');
  const [code, setCode] = useState('');
  const ready = how === 'counter' || (how === 'carrier' && carrier.trim() !== '');
  const send = () => {
    // the main waits (disabled) for a choice and a carrier's name, and so does Enter in a box
    onSend(
      how === 'counter'
        ? { how: 'counter' }
        : {
            how: 'carrier',
            carrier: carrier.trim(),
            ...(code.trim() === '' ? {} : { code: code.trim() }),
          },
    );
  };
  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('orders.outsideTitle', { number: doc.record.number })}
      whole={doc.record.number}
      subject={t('orders.sendSubject', {
        number: doc.record.number,
        name: doc.record.customer.name,
      })}
      sheet
      acts={{
        main: {
          label: t(how === 'counter' ? 'orders.outsideCounterMain' : 'orders.outsideCarrierMain'),
          onClick: send,
          disabled: !ready,
          busy,
        },
        others: [{ label: t('orders.keepAsIs'), onClick: onClose }],
      }}
    >
      <Stack gap="sm">
        <Radio.Group label={t('orders.outsideHow')} value={how} onChange={setHow}>
          <Stack gap="xs" mt="xs">
            {ways.counter && (
              <ChoiceCard value="counter" on={how === 'counter'}>
                {t('orders.outsideCounter')}
              </ChoiceCard>
            )}
            {ways.carrier && (
              <ChoiceCard value="carrier" on={how === 'carrier'}>
                {t('orders.outsideCarrier')}
              </ChoiceCard>
            )}
          </Stack>
        </Radio.Group>
        {how === 'counter' && <Text>{t('orders.outsideCounterNote')}</Text>}
        {how === 'carrier' && (
          <>
            <TextInput
              label={t('orders.outsideCarrierName')}
              required
              maxLength={CARRIER_MAX}
              value={carrier}
              onChange={(event) => setCarrier(event.currentTarget.value)}
            />
            <TextInput
              label={t('orders.outsideCode')}
              maxLength={CARRIER_CODE_MAX}
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
            />
          </>
        )}
        <StepSays
          save={{ outcome }}
          failed={t('orders.outsideFailed')}
          forbidden={forbidden}
          onTheirs={onTheirs}
        />
      </Stack>
    </Dialog>
  );
}

/** What the order's page holds of "Giao ngoài": the row's two acts (`go` opens the window, on a confirmed order with no
 * delivery; `done` confirms an order sent with a carrier delivered), the window, and what the last press left (`says`, drawn
 * under the head) and whether one is under way. Each is for whoever may press the step it lands on (`usePresses`). */
export function useOutside(
  page: PageProps,
  doc: OrderDoc | null,
  onDone: (saved: SavedOrder) => void,
  onTheirs: (current: OrderDoc) => void,
) {
  const { t } = useTranslation();
  const presses = usePresses(page);
  const going = useSave<OrderDoc>(presses.page);
  const finishing = useSave<OrderDoc>(presses.page);
  const [asking, setAsking] = useState(false);
  const actOf = usePressActs(page);
  const officeMay = officeDelivers(useFlow(page));
  // neither way where the goods would leave over a step kept from this person
  const ways = {
    counter: presses.may({ press: 'outside', how: 'counter' }, doc?.record),
    carrier: presses.may({ press: 'outside', how: 'carrier' }, doc?.record),
  };
  const offered =
    (ways.counter || ways.carrier) && doc !== null && mayGoOutside(doc.record) ? doc : null;
  const awaiting =
    doc !== null && awaitsOutside(doc.record) && presses.may({ press: 'outsideDone' }) ? doc : null;
  // a company that lets the office mark a waiting note delivered, in its driver's place
  const byOffice =
    officeMay && doc !== null && awaitsOffice(doc.record) && presses.may({ press: 'delivered' })
      ? doc
      : null;
  const forbidden = t(presses.on ? 'orders.pressForbidden' : 'orders.outsideForbidden');
  const close = () => {
    setAsking(false);
    going.clear();
  };
  const finishedAt = (saved: SavedOrder) => {
    setAsking(false);
    onDone(saved);
  };
  return {
    busy: going.busy || finishing.busy,
    go: offered
      ? {
          word: t('orders.outside'),
          onPress: () => {
            going.clear();
            setAsking(true);
          },
        }
      : undefined,
    done: awaiting
      ? {
          word: actOf('order', 'fulfil') ?? t('orders.outsideDone'),
          onPress: () => {
            void finishing
              .run(() => page.api.outsideDelivered(awaiting.record.id, { version: awaiting.v }))
              .then((done) => done && onDone(done.doc));
          },
        }
      : byOffice
        ? {
            word: actOf('order', 'fulfil') ?? t('orders.outsideDone'),
            onPress: () => {
              void finishing
                .run(() => page.api.markDelivered(byOffice.record.id, { version: byOffice.v }))
                .then((done) => done && onDone(done.doc));
            },
          }
        : undefined,
    dialog:
      asking && offered ? (
        <OutsideDialog
          doc={offered}
          ways={ways}
          forbidden={forbidden}
          busy={going.busy}
          outcome={going.outcome}
          onSend={(outside) =>
            void going
              .run(() =>
                page.api.sendOrderOutside(offered.record.id, { version: offered.v, outside }),
              )
              .then((done) => done && finishedAt(done.doc))
          }
          onTheirs={(current) => {
            close();
            onTheirs(current);
          }}
          onClose={close}
        />
      ) : null,
    says: (
      <>
        <StepSays
          save={finishing}
          failed={t('orders.outsideFailed')}
          forbidden={forbidden}
          onTheirs={onTheirs}
        />
        {/* the refusal that took the window's press away with it */}
        {presses.on && asking && !offered && going.outcome?.kind === 'forbidden' && (
          <FormMessage kind="error">{forbidden}</FormMessage>
        )}
      </>
    ),
  };
}
