import { Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';

/** What a section of a record's page on a phone says where none of its fields has a value: one line in italic muted words, so the page never reads as broken. */
export function NothingYet() {
  const { t } = useTranslation();
  return (
    <Text size="sm" fs="italic" c="var(--credo-text-muted)">
      {t('person.nothingYet')}
    </Text>
  );
}
