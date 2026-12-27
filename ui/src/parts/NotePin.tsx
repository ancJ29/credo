import {
  can,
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
import { putDelivery, useCopy } from '../copies';
import { ICON_SIZES } from '../design-system/tokens';
import { textIn } from '../listSheet';
import type { PageProps } from '../page';
import { pinOn } from '../pin';
import { useSave } from '../useSave';
import { PinWindow } from './PinWindow';
import { StepSays } from './StepSays';

/**
 * The pin of a waiting note's address, on its own page, only where a form's press would be drawn (`pinOn`) and for
 * whoever may edit orders: a note's address is fixed at the give, so this is where it gains its point afterwards, a late
 * note too, whose map then opens at the door. `under` says the note has no point and offers the press, for under the
 * customer's card; `acts` is the change of a point it holds, for the page's "⋯"; `window` is the map's; `says` why a save
 * was refused. The map opens on the point the customer's record holds for the same address, where the note has none.
 * `onTheirs` shows their newer delivery.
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
  const on = pinOn(page);
  const address = textIn(doc?.record.customer.extra['address']).trim();
  const may =
    on !== undefined &&
    doc?.record.state === 'waiting' &&
    address !== '' &&
    can(page.user, 'orders.canEdit');
  const point = doc ? pointOf(doc.record.customer.extra) : undefined;
  const customerId = doc ? customerIdOf(doc.record.customer) : null;
  const customers = useCopy('customers', page, {
    every: true,
    enabled: may && !point && customerId !== null,
  });
  const record = customers.data?.records.find(({ record: one }) => one.id === customerId)?.record;
  const held =
    point ??
    (record ? customerPlaces(record) : [])
      .filter((place) => samePlace(place, { address }))
      .map(pointOf)
      .find((one) => one !== undefined);
  const save = async ({ record: one, v }: DeliveryDoc, to: Point) => {
    setOpen(false);
    const result = await saving.run(() => page.api.setPoint(one.id, { version: v, point: to }));
    if (result) putDelivery(client, result.doc);
  };
  return {
    under:
      may && !point ? (
        <Stack gap={0} align="flex-start">
          <Text size="sm">{t('stops.noPlace')}</Text>
          <ActionButton
            meaning="quiet"
            icon={<IconMapPin size={ICON_SIZES.button} aria-hidden />}
            busy={saving.busy}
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
              disabled: saving.busy,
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
      <StepSays
        save={saving}
        failed={t('pin.failed')}
        forbidden={t('pin.forbidden')}
        onTheirs={onTheirs}
      />
    ),
    clear: saving.clear,
  };
}
