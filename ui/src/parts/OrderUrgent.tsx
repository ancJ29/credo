import { can, orderOpen, type OrderDoc, type SavedOrder } from '@credo/shared';
import { IconFlame, IconFlameOff } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { ICON_SIZES } from '../design-system/tokens';
import { failedWords } from '../failedWords';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

/**
 * The press that marks an order urgent ("Gấp") or takes the mark off, for whoever may edit orders, on any order not
 * finished (a draft too). Not offered while a draft's form holds changes not saved (`typed`): its write would move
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
    doc && can(page.user, 'orders.canEdit') && !typed && orderOpen(doc.record)
      ? () => {
          if (save.busy) return;
          void save
            .run(() => page.api.markOrderUrgent(doc.record.id, { version: doc.v, urgent: !on }))
            .then((done) => done && onDone(done.doc));
        }
      : undefined;
  const { outcome } = save;
  return {
    act: press && {
      word: t(on ? 'orders.urgentOff' : 'orders.urgentOn'),
      icon: on ? <IconFlameOff size={ICON_SIZES.button} /> : <IconFlame size={ICON_SIZES.button} />,
      onPress: press,
    },
    says: (
      <SaveMessage
        outcome={outcome?.kind ?? null}
        words={{
          failed: failedWords(
            t,
            t('orders.urgentFailed'),
            outcome?.kind === 'failed' ? outcome.detail : null,
          ),
          forbidden: t('orders.urgentForbidden'),
          conflict: t('orders.conflict'),
          reload: t('orders.showTheirs'),
        }}
        onReload={() => {
          if (outcome?.kind !== 'conflict' || !outcome.current) return;
          onTheirs(outcome.current);
          // their order is drawn: the press's own message goes with it
          save.clear();
        }}
      />
    ),
  };
}
