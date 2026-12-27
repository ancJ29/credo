import type { Language } from '@credo/shared';
import { IconBuilding, IconNote } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Fold } from '../components/atoms/Fold';
import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { ownHeld, RecordOwn, type useOwnBoxes } from './RecordOwn';

/** The order form's last two sections, the company's own fields (where it has any) and the note: folds on a phone, a
 * draft's ruled as its register's rows and a new order's as plain open rows; from 768 each its card, drawn open. */
export function OrderFormMore({
  phone,
  existing,
  own,
  note,
  noteBox,
}: {
  phone: boolean;
  /** A draft being edited, not a new order. */
  existing: boolean;
  own: ReturnType<typeof useOwnBoxes>;
  note: string;
  noteBox: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const held = ownHeld(own.fields, own.stored, i18n.language as Language);
  // A draft's edit on a phone keeps its sections folded, a refused one opening; each grey line says what is held.
  if (phone && existing)
    return (
      <>
        {own.fields.length > 0 && (
          <SectionCard
            fold="own"
            title={t('own.title')}
            line={held.map(({ value }) => value).join(', ')}
            failed={own.refused.length > 0 || own.tooLong}
          >
            <RecordOwn own={own} bare />
          </SectionCard>
        )}
        <SectionCard fold="note" title={t('orders.note')} line={note}>
          {noteBox}
        </SectionCard>
      </>
    );
  if (phone)
    return (
      <>
        {own.fields.length > 0 && <RecordOwn own={own} />}
        <Fold title={t('orders.note')} titleProps={TYPE.rowTitle} startOpen={note !== ''} ruled>
          {noteBox}
        </Fold>
      </>
    );
  // From 768 a section is its card, drawn open, its icon in the head as the others'.
  return (
    <>
      {own.fields.length > 0 && (
        <SectionCard record icon={<IconBuilding size={ICON_SIZES.inline} />} title={t('own.title')}>
          <RecordOwn own={own} bare />
        </SectionCard>
      )}
      <SectionCard record icon={<IconNote size={ICON_SIZES.inline} />} title={t('orders.note')}>
        {noteBox}
      </SectionCard>
    </>
  );
}
