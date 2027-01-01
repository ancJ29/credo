import { Group } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { NoteMark } from '../components/atoms/NoteMark';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Tag } from '../components/atoms/Tag';

/** What a status may carry beside it: late, urgent and the days its goods have been held. */
export type Marked = { late: boolean; urgent: boolean; held?: number | null };

export const isMarked = ({ late, urgent, held }: Marked) => late || urgent || Boolean(held);

/** The marks of `StatusMarked` alone, for a row that sets them apart from the chip. */
export function StatusMarks({ late, urgent, held }: Marked) {
  const { t } = useTranslation();
  return (
    <>
      {late && <NoteMark kind="late" />}
      {urgent && <NoteMark kind="urgent" />}
      {held ? <Tag meaning="warning">{t('orders.heldDays', { count: held })}</Tag> : null}
    </>
  );
}

/** A status chip and, after it, "Quá hạn" (late, amber) and "Gấp" (urgent, red) as `NoteMark`'s solid pills where they hold, and "Giữ N ngày" for an order's goods held with no delivery (`held`, the days); with none of them it is the chip alone, drawn as it always was. */
export function StatusMarked({
  late,
  urgent,
  held,
  oneLine = false,
  ...chip
}: {
  late: boolean;
  urgent: boolean;
  held?: number | null;
  /** In a table's row, whose column takes the room: the chip and its marks never break onto two lines. */
  oneLine?: boolean;
} & Parameters<typeof StatusBadge>[0]) {
  if (!isMarked({ late, urgent, held })) return <StatusBadge {...chip} />;
  return (
    <Group gap={4} wrap={oneLine ? 'nowrap' : 'wrap'} component="span">
      <StatusBadge {...chip} />
      <StatusMarks late={late} urgent={urgent} held={held} />
    </Group>
  );
}
