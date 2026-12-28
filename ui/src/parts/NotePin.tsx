import {
  ATTEMPTS,
  can,
  type CustomerDoc,
  customerIdOf,
  customerPlaces,
  type DeliveryDoc,
  type Point,
  pointOf,
  samePlace,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconMapPin } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MenuAct } from '../components/atoms/ActionMenu';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { putDelivery, putDoc, useCopy } from '../copies';
import { ICON_SIZES } from '../design-system/tokens';
import { textIn } from '../listSheet';
import type { PageProps } from '../page';
import { pinOn } from '../pin';
import { useSave } from '../useSave';
import { useOpenedOn } from '../useOpenedOn';
import { mayFill } from './CustomerContact';
import { PinWindow } from './PinWindow';
import { StepSays } from './StepSays';

/** A customer's `extra` with the point set on each of its places that is this address, the main one and the book's, every
 * other key kept as it is; null where no place is that address, or each holds the point already. */
function pointedExtra(extra: Record<string, unknown>, address: string, { lat, lng }: Point) {
  let changed = false;
  const at = (held: unknown) => {
    const place = Object(held) as { address?: unknown; lat?: unknown; lng?: unknown };
    if (
      typeof place.address !== 'string' ||
      !samePlace({ address: place.address }, { address }) ||
      (place.lat === lat && place.lng === lng)
    )
      return held;
    changed = true;
    return { ...place, lat, lng };
  };
  const main = at(extra) as Record<string, unknown>;
  const book = main['addresses'];
  const next = Array.isArray(book) ? { ...main, addresses: book.map(at) } : main;
  return changed ? next : null;
}

/**
 * The pin of a waiting note's address, on its own page, only where a form's press would be drawn (`pinOn`) and for
 * whoever may edit orders: a note's address is fixed at the give, so this is where it gains its point afterwards, a late
 * note too, whose map then opens at the door. `under` says the note has no point and offers the press, for under the
 * customer's card; `acts` is the change of a point it holds, for the page's "⋯"; `window` is the map's; `says` why a save
 * was refused. The map opens on the point the customer's record holds for the same address, where the note has none.
 * `onTheirs` shows their newer delivery.
 *
 * The note's pin saved, it is kept for the customer too, for whoever may see and change customers: on the places of their
 * record that are the note's address, over the version read and tried again on a newer one. `says` then tells whether it
 * was; nothing is written or said for a walk-in, a deleted customer or a customer with no such address.
 */
export function useNotePin(
  page: PageProps,
  doc: DeliveryDoc | null,
  onTheirs: (current: DeliveryDoc) => void,
): { under: ReactNode; acts: MenuAct[]; window: ReactNode; says: ReactNode; clear: () => void } {
  const { t } = useTranslation();
  const client = useQueryClient();
  const saving = useSave<DeliveryDoc>(page);
  const [open, setOpen] = useState(false);
  const keeping = useSave<null>(page);
  /** What keeping the pin for the customer came to, on the note it was saved from. */
  const [kept, setKept] = useState<{ note: string; name: string; as?: 'saved' | 'outrun' }>();
  const on = pinOn(page);
  const address = textIn(doc?.record.customer.extra['address']).trim();
  const may =
    on !== undefined &&
    doc?.record.state === 'waiting' &&
    address !== '' &&
    can(page.user, 'orders.canEdit');
  const point = doc ? pointOf(doc.record.customer.extra) : undefined;
  const customerId = doc ? customerIdOf(doc.record.customer) : null;
  const keeps = may && customerId !== null && mayFill(page.user);
  const customers = useCopy('customers', page, {
    every: true,
    enabled: keeps || (may && !point && customerId !== null),
  });
  const record = customers.data?.records.find(({ record: one }) => one.id === customerId)?.record;
  const held =
    point ??
    (record ? customerPlaces(record) : [])
      .filter((place) => samePlace(place, { address }))
      .map(pointOf)
      .find((one) => one !== undefined);
  // the map's one box is the pin itself: another's pin set since it opened is met as a conflict
  const opened = useOpenedOn(
    open && doc ? { v: doc.v, values: { pin: pointOf(doc.record.customer.extra) ?? null } } : null,
    ['pin'],
  );
  const keep = async (note: string, name: string, to: Point) => {
    const listed = customers.data ?? (await customers.check()).data;
    // The list could not be read: whether they hold the address is not known.
    if (!listed) return setKept({ note, name, as: 'outrun' });
    let base: CustomerDoc | undefined = listed.records.find((one) => one.record.id === customerId);
    // a customer deleted since holds no place to keep it on
    for (let attempt = 0; base && attempt < ATTEMPTS; attempt++) {
      const { v, record: held } = base;
      const extra = pointedExtra(held.extra, address, to);
      if (!extra) return;
      setKept({ note, name: held.name });
      const sent = await keeping.run(async () => {
        const result = await page.api.saveCustomer(held.id, {
          version: v,
          name: held.name,
          extra,
        });
        return result.kind === 'conflict'
          ? { kind: 'moved' as const, theirs: result.current }
          : result;
      });
      // refused or failed: said from `keeping`
      if (sent === null) return;
      if (sent.kind === 'saved') {
        putDoc(client, 'customers', sent.doc, sent.copy);
        return setKept({ note, name: held.name, as: 'saved' });
      }
      base = sent.theirs;
      putDoc(client, 'customers', base);
      if (attempt === ATTEMPTS - 1) setKept({ note, name: held.name, as: 'outrun' });
    }
  };
  const save = async ({ record: one }: DeliveryDoc, to: Point) => {
    setOpen(false);
    setKept(undefined);
    keeping.clear();
    const result = await saving.run(() =>
      page.api.setPoint(one.id, { version: opened.v, point: to }),
    );
    if (!result) return;
    putDelivery(client, result.doc);
    if (keeps) await keep(one.id, one.customer.name, to);
  };
  const { outcome } = keeping;
  const notKept =
    kept?.as === 'outrun' ||
    outcome?.kind === 'forbidden' ||
    // gone: deleted meanwhile, nothing to say
    (outcome?.kind === 'failed' && outcome.why !== 'gone');
  const keptSays =
    kept === undefined || kept.note !== doc?.record.id ? null : kept.as === 'saved' ? (
      <FormMessage kind="success" reveal>
        {t('contact.pinKept', { name: kept.name })}
      </FormMessage>
    ) : notKept ? (
      <FormMessage kind="error" reveal>
        {t('contact.pinNotKept', { name: kept.name })}
      </FormMessage>
    ) : null;
  return {
    under:
      may && !point ? (
        <Stack gap={0} align="flex-start">
          <Text size="sm">{t('stops.noPlace')}</Text>
          <ActionButton
            meaning="quiet"
            icon={<IconMapPin size={ICON_SIZES.button} aria-hidden />}
            busy={saving.busy || keeping.busy}
            onClick={() => setOpen(true)}
          >
            {t('pin.press')}
          </ActionButton>
        </Stack>
      ) : null,
    acts:
      may && point
        ? [
            {
              label: t('pin.change'),
              icon: <IconMapPin size={ICON_SIZES.field} />,
              onClick: () => setOpen(true),
              disabled: saving.busy || keeping.busy,
            },
          ]
        : [],
    window: open && may && (
      <PinWindow
        on={on}
        address={address}
        pin={held}
        done={t('parts.save')}
        noMap={t('pin.noMapRetry')}
        onDone={(to) => void save(doc, to)}
        onClose={() => setOpen(false)}
      />
    ),
    says: (
      <>
        <StepSays
          save={saving}
          failed={t('pin.failed')}
          forbidden={t('pin.forbidden')}
          onTheirs={onTheirs}
        />
        {keptSays}
      </>
    ),
    clear: () => {
      saving.clear();
      setKept(undefined);
    },
  };
}
