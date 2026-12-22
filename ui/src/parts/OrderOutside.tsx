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
import { Dialog } from '../components/organisms/Dialog';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { failedWords } from '../failedWords';
import { useFlow, usePressActs } from '../flow';
import type { PageProps } from '../page';
import { type Outcome, useSave } from '../useSave';

/** The window of "Giao ngoài": how the order leaves with no company delivery, none chosen first (the counter finishes the order with no way back, so a slip never finishes one); for a carrier its name and, if it has one, its code. */
function OutsideDialog({
  doc,
  busy,
  outcome,
  onSend,
  onTheirs,
  onClose,
}: {
  doc: OrderDoc;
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
            <ChoiceCard value="counter" on={how === 'counter'}>
              {t('orders.outsideCounter')}
            </ChoiceCard>
            <ChoiceCard value="carrier" on={how === 'carrier'}>
              {t('orders.outsideCarrier')}
            </ChoiceCard>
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
        <SaveMessage
          outcome={outcome?.kind ?? null}
          words={{
            failed: failedWords(
              t,
              t('orders.outsideFailed'),
              outcome?.kind === 'failed' ? outcome.detail : null,
            ),
            forbidden: t('orders.outsideForbidden'),
            conflict: t('orders.conflict'),
            reload: t('orders.showTheirs'),
          }}
          onReload={() =>
            outcome?.kind === 'conflict' && outcome.current && onTheirs(outcome.current)
          }
        />
      </Stack>
    </Dialog>
  );
}

/** What the order's page holds of "Giao ngoài": the row's two acts (`go` opens the window, on a confirmed order with no
 * delivery; `done` confirms an order sent with a carrier delivered), the window, and what the last press left (`says`, drawn
 * under the head) and whether one is under way. Both are for whoever may edit orders. */
export function useOutside(
  page: PageProps,
  doc: OrderDoc | null,
  editor: boolean,
  onDone: (saved: SavedOrder) => void,
  onTheirs: (current: OrderDoc) => void,
) {
  const { t } = useTranslation();
  const going = useSave<OrderDoc>(page);
  const finishing = useSave<OrderDoc>(page);
  const [asking, setAsking] = useState(false);
  const actOf = usePressActs(page);
  const officeMay = officeDelivers(useFlow(page));
  const offered = editor && doc !== null && mayGoOutside(doc.record) ? doc : null;
  const awaiting = editor && doc !== null && awaitsOutside(doc.record) ? doc : null;
  // a company that lets the office mark a waiting note delivered, in its driver's place
  const byOffice = editor && officeMay && doc !== null && awaitsOffice(doc.record) ? doc : null;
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
      <SaveMessage
        outcome={finishing.outcome?.kind ?? null}
        words={{
          failed: failedWords(
            t,
            t('orders.outsideFailed'),
            finishing.outcome?.kind === 'failed' ? finishing.outcome.detail : null,
          ),
          forbidden: t('orders.outsideForbidden'),
          conflict: t('orders.conflict'),
          reload: t('orders.showTheirs'),
        }}
        onReload={() => {
          const { outcome } = finishing;
          if (outcome?.kind !== 'conflict' || !outcome.current) return;
          onTheirs(outcome.current);
          finishing.clear();
        }}
      />
    ),
  };
}
