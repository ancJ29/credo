import { useTranslation } from 'react-i18next';
import { Placeholder } from '../components/atoms/Placeholder';

/** What a section of a record's page on a phone says where none of its fields has a value: one placeholder line, so the page never reads as broken. */
export function NothingYet() {
  const { t } = useTranslation();
  return <Placeholder>{t('person.nothingYet')}</Placeholder>;
}
