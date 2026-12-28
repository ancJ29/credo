import {
  type Employee,
  type Language,
  phoneShown,
  staffConfig,
  type StaffSetup,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { DetailField } from '../components/molecules/DetailField';
import { RecordFacts } from '../components/organisms/RecordFacts';
import type { Draft } from '../profileDraft';
import { PERSONAL_BOXES, personalLines } from '../sees';
import { heldGroups, useOwnGroup } from './RecordCells';

/** A person's profile read from 768, in one card: the phones and the note, the personal items (for whoever may see
 * them) and the company's own fields. The name, the code, the department and the position are the head's. */
export function PersonFacts({
  employee,
  setup,
  held,
  seesPersonal,
  today,
}: {
  employee: Employee;
  setup: StaffSetup;
  /** What the person holds, as the texts their boxes would open with. */
  held: Draft;
  seesPersonal: boolean;
  today: string;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { fields, customFields } = staffConfig(setup);
  const ownGroup = useOwnGroup();
  const personal = seesPersonal
    ? personalLines(held.personal, fields, { t, language, today })
        .flat()
        .filter(({ value }) => value !== '')
    : [];
  return (
    <RecordFacts
      groups={heldGroups([
        {
          key: 'contact',
          facts: [
            held.phone !== '' && {
              key: 'phone',
              label: t('person.phone'),
              value: phoneShown(held.phone),
            },
            fields.personalPhone &&
              held.personalPhone !== '' && {
                key: 'personalPhone',
                label: t('person.personalPhone'),
                value: phoneShown(held.personalPhone),
              },
            held.note !== '' && {
              key: 'note',
              wide: true,
              label: t('person.note'),
              value: held.note,
            },
          ],
        },
        {
          key: 'personal',
          facts: personal.map((line) => ({
            key: line.label,
            wide: line.label === t(PERSONAL_BOXES.address.word),
            node: <DetailField {...line} />,
          })),
        },
        ownGroup([{ fields: customFields, extra: employee.extra }]),
      ])}
    />
  );
}
