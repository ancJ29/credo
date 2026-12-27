import { can, type DeliveryDoc } from '@credo/shared';
import { IconArrowBarToUp } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { MenuAct } from '../components/atoms/ActionMenu';
import { putDelivery } from '../copies';
import { isLate } from '../deliveryMarks';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { carries } from '../sees';
import { useSave } from '../useSave';
import { StepSays } from './StepSays';

/**
 * "Giao trước" on a delivery's own page, only where the company has a driver's round (`page.shop`): `mark` says a waiting
 * note holds it; `acts` is the press for the page's "⋯" that sets it or takes it off, for whoever may edit orders and
 * for the note's own driver; `says` is why a press was refused. `onTheirs` shows their newer delivery.
 */
export function useNoteFirst(
  page: PageProps,
  doc: DeliveryDoc | null,
  onTheirs: (current: DeliveryDoc) => void,
): { mark: boolean; acts: MenuAct[]; says: ReactNode; clear: () => void } {
  const { t } = useTranslation();
  const client = useQueryClient();
  const saving = useSave<DeliveryDoc>(page);
  // a late note is not put in order, so it is offered no press and wears no mark
  const waiting =
    page.shop !== undefined && doc?.record.state === 'waiting' && !isLate(doc.record, page.today());
  const mark = waiting && doc.record.first === true;
  const may =
    waiting &&
    (can(page.user, 'orders.canEdit') ||
      (can(page.user, 'deliveries.canDeliver') && carries(page.user, doc.record)));
  const set = async ({ record, v }: DeliveryDoc) => {
    const result = await saving.run(() =>
      page.api.setFirst(record.id, { version: v, first: !mark }),
    );
    if (result) putDelivery(client, result.doc);
  };
  return {
    mark,
    acts: may
      ? [
          {
            label: t(mark ? 'stops.undoFirst' : 'stops.first'),
            icon: <IconArrowBarToUp size={ICON_SIZES.field} />,
            onClick: () => void set(doc),
            disabled: saving.busy,
          },
        ]
      : [],
    says: (
      <StepSays
        save={saving}
        failed={t('stops.failed')}
        forbidden={t('stops.forbidden')}
        onTheirs={onTheirs}
      />
    ),
    clear: saving.clear,
  };
}
