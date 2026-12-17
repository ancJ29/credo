import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';

/** What the first setup made, said once above the list: the departments and the people, and where the people are named; with no people, the departments alone. The cross closes it, and that is all it does. */
export function MadeNotice({
  made,
  onClose,
}: {
  made: { departments: number; people: number };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const departments = t(
    made.departments === 1 ? 'firstSetup.departmentsOfOne' : 'firstSetup.departmentsOf',
    {
      count: made.departments,
    },
  );
  if (made.people === 0) {
    return (
      <FormMessage kind="saved" onClose={onClose}>
        {t('firstSetup.madeDepartments', { departments })}
      </FormMessage>
    );
  }
  return (
    <FormMessage
      kind="saved"
      title={t('firstSetup.made', {
        departments,
        staff: t('firstSetup.staffOf', { count: made.people }),
      })}
      onClose={onClose}
      act={
        <ActionButton meaning="other" to="/staff/names">
          {t('firstSetup.nameThem')}
        </ActionButton>
      }
    >
      {t('firstSetup.madeNext')}
    </FormMessage>
  );
}
