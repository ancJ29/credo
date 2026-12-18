import { Group } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Tag } from '../components/atoms/Tag';

/** A status chip and, after it, "Trễ" (late) and "Gấp" (urgent) where they hold; with neither it is the chip alone, drawn as it always was. */
export function StatusMarked({
  late,
  urgent,
  ...chip
}: { late: boolean; urgent: boolean } & Parameters<typeof StatusBadge>[0]) {
  const { t } = useTranslation();
  if (!late && !urgent) return <StatusBadge {...chip} />;
  return (
    <Group gap={4} wrap="wrap" component="span">
      <StatusBadge {...chip} />
      {late && <Tag meaning="danger">{t('orders.late')}</Tag>}
      {urgent && <Tag meaning="warning">{t('orders.urgent')}</Tag>}
    </Group>
  );
}
