import { can, orderOpen, type OrderDoc, type SavedOrder } from '@credo/shared';
import { IconFlame, IconFlameOff } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { StepSays } from './StepSays';

/**
 * The press that marks an order urgent ("Gấp") or takes the mark off, for whoever may edit orders, on any order not
 * finished (a draft too). Drawn disabled while a draft's form holds changes not saved (`typed`): its write would move
 * the version under the form. `act` is the press, for the "⋯" menu on a phone and the status row from 768; `says` is
 * what the last press left (a failure, a refusal, a newer order), drawn once under the head.
 */
export function useUrgent(
  page: PageProps,
  doc: OrderDoc | null,
  typed: boolean,
  onDone: (saved: SavedOrder) => void,
  onTheirs: (current: OrderDoc) => void,
) {
  const { t } = useTranslation();
  const save = useSave<OrderDoc>(page);
  const on = doc?.record.urgent === true;
  const press =
    doc && can(page.user, 'orders.canEdit') && orderOpen(doc.record)
      ? () => {
          if (save.busy || typed) return;
          void save
            .run(() => page.api.markOrderUrgent(doc.record.id, { version: doc.v, urgent: !on }))
            .then((done) => done && onDone(done.doc));
        }
      : undefined;
  return {
    act: press && {
      word: t(on ? 'orders.urgentOff' : 'orders.urgentOn'),
      icon: on ? <IconFlameOff size={ICON_SIZES.button} /> : <IconFlame size={ICON_SIZES.button} />,
      onPress: press,
      disabled: typed,
    },
    says: (
      <StepSays
        save={save}
        failed={t('orders.urgentFailed')}
        forbidden={t('orders.urgentForbidden')}
        onTheirs={onTheirs}
      />
    ),
  };
}
