import {
  awaitsOutside,
  type OfferedAct,
  CARRIER_CODE_MAX,
  CARRIER_MAX,
  type OrderDoc,
  type Outside,
  type SavedOrder,
} from '@credo/shared';
import { Autocomplete, Radio, Stack, Text, TextInput } from '@mantine/core';
import { IconCircleCheck, IconPencil } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { ordersHeld } from '../copies';
import { ICON_SIZES } from '../design-system/tokens';
import { usePressActs, usePressColours } from '../flow';
import type { PageProps } from '../page';
import { usePresses } from '../presses';
import { usePhone } from '../usePhone';
import { type Outcome, useSave } from '../useSave';
import { useOpenedOn } from '../useOpenedOn';
import { ActionButton } from '../components/atoms/ActionButton';
import { BoxPress } from './BoxPress';
import { useSheetBox } from './PickBox';
import { PickSheet, SheetPress } from './PickSheet';
import { StepSays } from './StepSays';

/** The most carriers offered under the box at once. */
const OFFERED = 5;

/** The carrier's name as it is typed, offered from the names on the orders the page has read, the latest first. */
function CarrierBox({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const phone = usePhone();
  const { t } = useTranslation();
  const client = useQueryClient();
  const carriers = ordersHeld(client).flatMap(({ record: { outside } }) =>
    outside?.how === 'carrier' ? [outside.carrier] : [],
  );
  const names = [...new Set(carriers)];
  // With none used before there is nothing to choose: the box is typed on a phone too.
  if (phone && names.length > 0)
    return <PressedCarrier names={names.slice(0, OFFERED)} value={value} onChange={onChange} />;
  return (
    <Autocomplete
      label={t('orders.outsideCarrierName')}
      required
      maxLength={CARRIER_MAX}
      data={names}
      // drawn in a window alone, which focuses its box by itself: the list opens at a press or a letter
      openOnFocus={false}
      limit={OFFERED}
      value={value}
      onChange={onChange}
    />
  );
}

/** The carrier on a phone: the names used before in a sheet, and "Tên khác", which turns the sheet into one box, the keyboard opened by that press. */
function PressedCarrier({
  names,
  value,
  onChange,
}: {
  names: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();
  const sheet = useSheetBox();
  /** The name being typed, none while the list is shown. */
  const [typing, setTyping] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const label = t('orders.outsideCarrierName');
  const offered = value === '' || names.includes(value) ? names : [value, ...names];
  const close = () => {
    setTyping(null);
    sheet.close();
  };
  const keep = (next: string) => {
    close();
    onChange(next);
  };
  return (
    <>
      <BoxPress
        label={label}
        withAsterisk
        picks
        boxRef={sheet.box}
        shown={value}
        onOpen={sheet.show}
      />
      {sheet.open && (
        <PickSheet
          title={label}
          rows={offered.map((name) => ({ value: name, label: name }))}
          chosen={value}
          none={t('common.nothingFound')}
          onClose={close}
          onPick={keep}
          foot={() => (
            <SheetPress
              icon={<IconPencil size={ICON_SIZES.field} aria-hidden />}
              onPress={() => {
                // drawn and focused inside the press itself, or the phone opens no keyboard
                flushSync(() => setTyping(names.includes(value) ? '' : value));
                input.current?.focus();
              }}
            >
              {t('orders.carrierOther')}
            </SheetPress>
          )}
          instead={
            // the box has room above for its focus ring, which the sheet's header would cut
            typing === null ? undefined : (
              <Stack gap="sm" px="md" pt="xs" pb="md">
                <TextInput
                  ref={input}
                  aria-label={label}
                  maxLength={CARRIER_MAX}
                  value={typing}
                  onChange={(event) => setTyping(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    keep(typing.trim());
                  }}
                />
                <ActionButton meaning="main" wide onClick={() => keep(typing.trim())}>
                  {t('parts.done')}
                </ActionButton>
              </Stack>
            )
          }
        />
      )}
    </>
  );
}

/** What is typed in the window that puts a carrier or a tracking code right. */
type Mending = { field: 'carrier' | 'code'; value: string };

/** The window of a pencil beside the carrier or the tracking code: the one box, "Hủy" and "Lưu". */
function MendDialog({
  outside,
  mending,
  busy,
  outcome,
  forbidden,
  onType,
  onSave,
  onTheirs,
  onClose,
}: {
  outside: Extract<Outside, { how: 'carrier' }>;
  mending: Mending;
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  forbidden: string;
  onType: (value: string) => void;
  onSave: (next: Extract<Outside, { how: 'carrier' }>) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { field, value } = mending;
  const typed = value.trim();
  const carrier = field === 'carrier' ? typed : outside.carrier;
  const code = field === 'code' ? typed : (outside.code ?? '');
  // a code emptied is taken off; a carrier has to be named
  const offered = carrier !== '' && typed !== (outside[field] ?? '');
  return (
    <Dialog
      opened
      sheet
      quiet
      onClose={onClose}
      title={t(field === 'carrier' ? 'orders.changeCarrier' : 'orders.changeCode')}
      acts={{
        main: {
          label: t('parts.save'),
          // the press is off where nothing is offered, and so is Enter in the box: the form's submit press is it
          onClick: () => onSave({ how: 'carrier', carrier, ...(code === '' ? {} : { code }) }),
          busy,
          disabled: !offered,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      {field === 'carrier' ? (
        <CarrierBox value={value} onChange={onType} />
      ) : (
        <TextInput
          label={t('orders.outsideCode')}
          maxLength={CARRIER_CODE_MAX}
          value={value}
          onChange={(event) => onType(event.currentTarget.value)}
        />
      )}
      <StepSays
        save={{ outcome }}
        failed={t('orders.mendFailed')}
        forbidden={forbidden}
        onTheirs={onTheirs}
      />
    </Dialog>
  );
}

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
  const phone = usePhone();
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
      title={t('orders.outside')}
      subject={t('orders.sendSubject', {
        number: doc.record.number,
        name: doc.record.customer.name,
      })}
      sheet
      // no box is focused by itself on a phone: the carrier's, drawn at a choice, would open the keyboard
      quiet={phone}
      acts={{
        main: {
          label: t(how === 'counter' ? 'orders.outsideCounterMain' : 'orders.outsideCarrierMain'),
          onClick: send,
          disabled: !ready,
          busy,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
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
            <CarrierBox value={carrier} onChange={setCarrier} />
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
 * delivery; `done` asks, then marks an order delivered), the pencils' press on an order sent with a carrier (`mend`), the
 * window, and what the last press left (`says`, drawn under the head) and whether one is under way. Each is for whoever may
 * press the step it lands on (`usePresses`), a pencil for whoever may send with a carrier. */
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
  const mender = useSave<OrderDoc>(presses.page);
  const [asking, setAsking] = useState(false);
  /** Whether the last finishing press was for a carrier's order: its failure is said of that, the driver's of the step. */
  const [carried, setCarried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [mending, setMending] = useState<Mending | null>(null);
  const actOf = usePressActs(page);
  const colourOf = usePressColours(page);
  // neither way where the goods would leave over a step kept from this person
  const ways = {
    counter: presses.may({ press: 'outside', how: 'counter' }, doc?.record),
    carrier: presses.may({ press: 'outside', how: 'carrier' }, doc?.record),
  };
  const acts = doc ? presses.acts(doc.record) : new Set<OfferedAct>();
  const offered = acts.has('counter') || acts.has('carrier') ? doc : null;
  // the order while it waits for its carrier's delivery, with what it was sent with
  const sent =
    doc !== null && awaitsOutside(doc.record) && doc.record.outside?.how === 'carrier'
      ? { doc, outside: doc.record.outside }
      : null;
  const awaiting = sent && acts.has('carrierDelivered') ? sent : null;
  // who the list of the note's "delivered" names marks a waiting note delivered, in its driver's place
  const byOffice = acts.has('officeDelivered') ? doc : null;
  const mendable =
    sent && presses.may({ press: 'outside', how: 'carrier' }, sent.doc.record) ? sent : null;
  const read = ({ v, record: { outside } }: OrderDoc) => ({
    v,
    values:
      outside?.how === 'carrier' ? { carrier: outside.carrier, code: outside.code ?? '' } : {},
  });
  const opened = useOpenedOn(
    mending && mendable ? read(mendable.doc) : null,
    mending ? [mending.field] : [],
  );
  const forbidden = t(presses.on ? 'orders.pressForbidden' : 'orders.outsideForbidden');
  const closeMend = () => {
    setMending(null);
    mender.clear();
  };
  const close = () => {
    setAsking(false);
    going.clear();
  };
  const finishedAt = (saved: SavedOrder) => {
    setAsking(false);
    onDone(saved);
  };
  const word = actOf('order', 'fulfil') ?? t('orders.outsideDone');
  // what the press asked first does, and whom its question names: the carrier, or the driver reported for
  const finish = awaiting
    ? {
        line: t('orders.doneByCarrier', {
          carrier: awaiting.outside.carrier,
        }),
        run: () => page.api.outsideDelivered(awaiting.doc.record.id, { version: awaiting.doc.v }),
      }
    : byOffice
      ? {
          line: t('orders.doneByDriver', { name: byOffice.record.request?.driver.name }),
          run: () => page.api.markDelivered(byOffice.record.id, { version: byOffice.v }),
        }
      : undefined;
  const asked = finish && (awaiting?.doc ?? byOffice);
  return {
    /** A window is open over the order. */
    open: Boolean((confirming && finish) || (mending && mendable) || (asking && offered)),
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
    done: finish
      ? {
          word,
          // the office's report in the driver's place, not a carrier's delivery: a phone keeps it in "⋯"
          inDriversPlace: !awaiting,
          onPress: () => {
            finishing.clear();
            setConfirming(true);
          },
        }
      : undefined,
    mend: mendable
      ? (field: Mending['field']) => {
          mender.clear();
          setMending({ field, value: mendable.outside[field] ?? '' });
        }
      : undefined,
    dialog: (
      <>
        {confirming && finish && asked && (
          <Dialog
            opened
            sheet
            onClose={() => setConfirming(false)}
            title={`${word}?`}
            subject={t('orders.sendSubject', {
              number: asked.record.number,
              name: asked.record.customer.name,
            })}
            confirm={{
              tone: 'success',
              icon: <IconCircleCheck size={ICON_SIZES.button} />,
              lines: [finish.line, t('orders.doneForGood')],
            }}
            acts={{
              main: {
                label: word,
                colour: colourOf('order', 'fulfil'),
                busy: finishing.busy,
                // the window closes on any answer: a refusal is said under the head
                onClick: () => {
                  setCarried(Boolean(awaiting));
                  void finishing.run(finish.run).then((done) => {
                    setConfirming(false);
                    if (done) onDone(done.doc);
                  });
                },
              },
              others: [{ label: t('parts.cancel'), onClick: () => setConfirming(false) }],
            }}
          />
        )}
        {mending && mendable && (
          <MendDialog
            outside={mendable.outside}
            mending={mending}
            busy={mender.busy}
            outcome={mender.outcome}
            forbidden={forbidden}
            onType={(value) => setMending({ ...mending, value })}
            onSave={(outside) =>
              void mender
                .run(() =>
                  page.api.mendCarrier(mendable.doc.record.id, { version: opened.v, outside }),
                )
                .then((done) => {
                  if (!done) return;
                  setMending(null);
                  onDone(done.doc);
                })
            }
            onTheirs={(current) => {
              mender.clear();
              opened.shown(read(current));
              onTheirs(current);
            }}
            onClose={closeMend}
          />
        )}
        {asking && offered && (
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
              going.clear();
              onTheirs(current);
            }}
            onClose={close}
          />
        )}
      </>
    ),
    says: (
      <>
        <StepSays
          save={finishing}
          failed={t(carried ? 'orders.outsideFailed' : 'orders.stepFailed')}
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
