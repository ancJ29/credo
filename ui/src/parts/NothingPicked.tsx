import { Group, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';

/** A product with something to choose and nothing chosen, in a form: said, with the press that opens its grid. */
export function NothingPicked({
  names,
  product,
  disabled,
  onPick,
}: {
  /** The asked fields' names. */
  names: readonly string[];
  product: string;
  disabled?: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const listed = names.join(', ');
  return (
    <Group gap="sm" wrap="wrap">
      <Text>{t('orders.pickNone', { names: listed })}</Text>
      <ActionButton
        meaning="quiet"
        label={t('orders.pickLabel', { names: listed, product })}
        disabled={disabled}
        onClick={onPick}
      >
        {t('orders.pick')}
      </ActionButton>
    </Group>
  );
}
