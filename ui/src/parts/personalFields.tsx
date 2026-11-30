import {
  dayIsValid,
  type Employee,
  type LicenceClass,
  LICENCE_CLASSES,
  licenceSchema,
  type Personal,
  personalOf,
  personalSchema,
  type StaffFields,
} from '@credo/shared';
import { NativeSelect, TextInput } from '@mantine/core';
import { IconId } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { FieldPair } from './DetailCards';
import { SectionCard } from '../components/organisms/SectionCard';

/** What a form holds of the personal items, as typed: the ID card, the licence's three parts, the
 * two dates and the address. */
export type PersonalTexts = {
  idCard: string;
  licenceNumber: string;
  licenceClass: string;
  licenceExpires: string;
  birthDate: string;
  startDate: string;
  address: string;
};
export type PersonalKey = keyof PersonalTexts;
type Key = PersonalKey;

export const NO_PERSONAL: PersonalTexts = {
  idCard: '',
  licenceNumber: '',
  licenceClass: '',
  licenceExpires: '',
  birthDate: '',
  startDate: '',
  address: '',
};

/** The form's start: what the person already holds, an old record's dates and address included. */
export function personalTextsOf(employee: Pick<Employee, 'personal' | 'extra'>): PersonalTexts {
  const held = personalOf(employee);
  return {
    idCard: held.idCard ?? '',
    licenceNumber: held.licence?.number ?? '',
    licenceClass: held.licence?.class ?? '',
    licenceExpires: held.licence?.expires ?? '',
    birthDate: held.birthDate ?? '',
    startDate: held.startDate ?? '',
    address: held.address ?? '',
  };
}

/** Whether the company keeps any personal item: the card is drawn only then. */
export const keepsPersonal = (fields: Required<StaffFields>) =>
  fields.idCard || fields.licence || fields.birthDate || fields.startDate || fields.address;

/** Whether what was typed fits its item, by the schema the server checks it with. */
const FITS: Record<Key, (typed: string) => boolean> = {
  idCard: (typed) => personalSchema.shape.idCard.safeParse(typed).success,
  licenceNumber: (typed) => licenceSchema.shape.number.safeParse(typed).success,
  licenceClass: (typed) => LICENCE_CLASSES.some((each) => each === typed),
  licenceExpires: dayIsValid,
  birthDate: dayIsValid,
  startDate: dayIsValid,
  address: (typed) => personalSchema.shape.address.safeParse(typed).success,
};

/** The items, switched on, whose typed value does not fit. A value the person already holds is never
 * refused while it stands unchanged (`was`). */
export const refusedPersonal = (
  fields: Required<StaffFields>,
  texts: PersonalTexts,
  was: PersonalTexts = NO_PERSONAL,
): Key[] =>
  (Object.keys(FITS) as Key[]).filter((key) => {
    const kept = key.startsWith('licence') ? fields.licence : fields[key as 'idCard'];
    const typed = texts[key].trim();
    return kept && texts[key] !== was[key] && typed !== '' && !FITS[key](typed);
  });

/** What a save sends as `personal`: the typed items the company keeps, trimmed. An empty item is
 * left out, which empties it. */
export function personalToSend(fields: Required<StaffFields>, texts: PersonalTexts): Personal {
  const typed = (key: Key) => texts[key].trim();
  const licence = {
    ...(typed('licenceNumber') ? { number: typed('licenceNumber') } : {}),
    ...(typed('licenceClass') ? { class: typed('licenceClass') as LicenceClass } : {}),
    ...(typed('licenceExpires') ? { expires: typed('licenceExpires') } : {}),
  };
  return {
    ...(fields.idCard && typed('idCard') ? { idCard: typed('idCard') } : {}),
    ...(fields.licence && Object.keys(licence).length > 0 ? { licence } : {}),
    ...(fields.birthDate && typed('birthDate') ? { birthDate: typed('birthDate') } : {}),
    ...(fields.startDate && typed('startDate') ? { startDate: typed('startDate') } : {}),
    ...(fields.address && typed('address') ? { address: typed('address') } : {}),
  };
}

/** The words an item is refused in. */
type ErrorWord =
  | 'fields.invalidIdCard'
  | 'fields.invalidLicenceNumber'
  | 'fields.invalidDate'
  | 'fields.invalidText';

type Props = {
  fields: Required<StaffFields>;
  texts: PersonalTexts;
  refused: readonly Key[];
  readOnly: boolean;
  /** What a newer save holds for an item, said under its box. */
  newer?: Partial<Record<Key, string>>;
  onChange: (next: Partial<PersonalTexts>) => void;
};

/** The personal information card of a person's page and of the add form, for whoever may see it:
 * the ID card, the licence's number, class and expiry, the two dates and the address, each only while
 * the company keeps it. */
export function PersonalCard({ fields, texts, refused, readOnly, newer = {}, onChange }: Props) {
  const { t } = useTranslation();
  const input = (key: Key, error: ErrorWord, type?: 'date') => (
    <TextInput
      label={t(`fields.${key}`)}
      type={type}
      readOnly={readOnly}
      error={refused.includes(key) ? t(error) : undefined}
      description={newer[key]}
      value={texts[key]}
      onChange={(event) => onChange({ [key]: event.currentTarget.value })}
    />
  );
  return (
    <SectionCard icon={<IconId size={14} />} title={t('fields.personalCard')}>
      {fields.idCard && input('idCard', 'fields.invalidIdCard')}
      {fields.licence && (
        <FieldPair>
          {input('licenceNumber', 'fields.invalidLicenceNumber')}
          <NativeSelect
            label={t('fields.licenceClass')}
            disabled={readOnly}
            description={newer.licenceClass}
            value={texts.licenceClass}
            onChange={(event) => onChange({ licenceClass: event.currentTarget.value })}
            data={[
              { value: '', label: t('fields.noneChosen') },
              ...LICENCE_CLASSES.map((each) => ({ value: each, label: each })),
            ]}
          />
          {input('licenceExpires', 'fields.invalidDate', 'date')}
        </FieldPair>
      )}
      {(fields.startDate || fields.birthDate) && (
        <FieldPair>
          {fields.startDate && input('startDate', 'fields.invalidDate', 'date')}
          {fields.birthDate && input('birthDate', 'fields.invalidDate', 'date')}
        </FieldPair>
      )}
      {fields.address && input('address', 'fields.invalidText')}
    </SectionCard>
  );
}
