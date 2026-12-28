import { Group } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { NoteMark } from '../components/atoms/NoteMark';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Tag } from '../components/atoms/Tag';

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
  const { t } = useTranslation();
  if (!late && !urgent && !held) return <StatusBadge {...chip} />;
  return (
    <Group gap={4} wrap={oneLine ? 'nowrap' : 'wrap'} component="span">
      <StatusBadge {...chip} />
      {late && <NoteMark kind="late" />}
      {urgent && <NoteMark kind="urgent" />}
      {held ? <Tag meaning="warning">{t('orders.heldDays', { count: held })}</Tag> : null}
    </Group>
  );
}
