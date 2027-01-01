import { LICENCE_CLASSES, type StaffFields } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { IconId } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { DayBox } from './DayBox';
import { FieldPair } from './DetailCards';
import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES } from '../design-system/tokens';
import type { PersonalKey, PersonalTexts } from '../sees';
import { PickBox } from './PickBox';

type Key = PersonalKey;

/** The words an item is refused in. */
type ErrorWord =
  | 'fields.invalidIdCard'
  | 'fields.invalidLicenceNumber'
  | 'fields.invalidDate'
  | 'fields.invalidText';

/** How far back a phone's wheels open on an empty birth date. */
const BIRTH_YEARS_BACK = 30;

type Props = {
  fields: StaffFields;
  texts: PersonalTexts;
  refused: readonly Key[];
  readOnly: boolean;
  /** What a newer save holds for an item, said under its box. */
  newer?: Partial<Record<Key, string>>;
  onChange: (next: Partial<PersonalTexts>) => void;
  /** The card is a section of one record's page, folded on a phone as `RecordSections` says (`SectionCard`'s `fold`); the add form's is not. */
  fold?: string | true;
  /** Whether the card sits inside a frame already (the add form's fold): drawn plain, so there is one frame. */
  plain?: boolean;
};

/** The personal information card of a person's page and of the add form, for whoever may see it:
 * the ID card, the licence's number, class and expiry, the birth date, the start date and the address, each only while
 * the company keeps it. */
export function PersonalCard({
  fields,
  texts,
  refused,
  readOnly,
  newer = {},
  onChange,
  fold,
  plain,
}: Props) {
  const { t } = useTranslation();
  const input = (key: Key, error: ErrorWord) => (
    <TextInput
      label={t(`fields.${key}`)}
      readOnly={readOnly}
      error={refused.includes(key) ? t(error) : undefined}
      description={newer[key]}
      value={texts[key]}
      onChange={(event) => onChange({ [key]: event.currentTarget.value })}
    />
  );
  const dateInput = (key: Key) => (
    <DayBox
      label={t(`fields.${key}`)}
      readOnly={readOnly}
      error={refused.includes(key) ? t('fields.invalidDate') : undefined}
      description={newer[key]}
      value={texts[key] || null}
      onChange={(day) => onChange({ [key]: day ?? '' })}
      opensYearsBack={key === 'birthDate' ? BIRTH_YEARS_BACK : undefined}
    />
  );
  return (
    <SectionCard
      fold={fold}
      failed={refused.length > 0 || Object.keys(newer).length > 0}
      plain={plain}
      // Inside a form, no small capitals over the boxes' own labels.
      asWritten={plain}
      icon={<IconId size={ICON_SIZES.inline} />}
      title={t('fields.personalCard')}
    >
      {fields.idCard && input('idCard', 'fields.invalidIdCard')}
      {fields.licence && (
        <FieldPair>
          {input('licenceNumber', 'fields.invalidLicenceNumber')}
          <PickBox
            label={t('fields.licenceClass')}
            disabled={readOnly}
            description={newer.licenceClass}
            value={texts.licenceClass}
            onChange={(value) => onChange({ licenceClass: value as string })}
            data={[
              { value: '', label: t('fields.noneChosen') },
              ...LICENCE_CLASSES.map((each) => ({ value: each, label: each })),
            ]}
          />
          {dateInput('licenceExpires')}
        </FieldPair>
      )}
      {(fields.startDate || fields.birthDate) && (
        <FieldPair>
          {fields.birthDate && dateInput('birthDate')}
          {fields.startDate && dateInput('startDate')}
        </FieldPair>
      )}
      {fields.address && input('address', 'fields.invalidText')}
    </SectionCard>
  );
}
