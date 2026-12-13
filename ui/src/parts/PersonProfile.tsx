import {
  dayIsValid,
  type Employee,
  type Language,
  SHORT_NAME_MAX,
  type StaffSetup,
  phoneShown,
  staffConfig,
  type StaffUnit,
} from '@credo/shared';
import { Select, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconBuilding, IconId, IconNote, IconPhone, IconUser } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { UnitWords } from '../components/atoms/UnitWords';
import { PhoneText } from '../components/molecules/PhoneText';
import { DetailField } from '../components/molecules/DetailField';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { shownDay } from '../day';
import { ownValueShown } from '../ownValue';
import { departmentOf, idShown, licenceMark, unitName } from '../staffNames';
import { DetailColumns, FieldPair } from './DetailCards';
import { usePhone } from '../usePhone';
import { NothingYet } from './NothingYet';

import type { Draft } from '../profileDraft';
import { OwnFieldInput } from './ownFields';
import type { PersonalKey, PersonalTexts } from '../personalTexts';
import { PersonalCard } from './personalFields';
import { SectionCard } from '../components/organisms/SectionCard';

type Props = {
  employee: Employee;
  setup: StaffSetup;
  /** Whether the person may see the personal items (the right, and the company keeping any). */
  seesPersonal: boolean;
  /** Whether the person's details are boxes: only for one who may change them. */
  editing: boolean;
  /** The root chooses the department and the position; anyone else reads them. */
  root: boolean;
  draft: Draft;
  onChange: (next: Partial<Draft>) => void;
  /** Whether the form was sent: a phone that is refused is then said before its box is left. */
  tried?: boolean;
  /** The own fields and personal items refused after a try, by key. */
  refusedOwn: readonly string[];
  refusedPersonal: readonly PersonalKey[];
  /** What a newer save holds for a key (`name`, `own.<key>`, `personal.<key>`), said under its box. */
  newer: Record<string, string>;
  today: string;
  /** The root's way to the code's dialog, beside the code in the boxes. */
  onOpenCode?: () => void;
  /** The card of the person's dangerous acts, drawn last in the side (below 992, last of the tab); none while the person is edited or where no act is the viewer's. */
  danger?: ReactNode;
  /** Leaves out the basic card while the person is read, where the page's header already shows each of its values (a phone's). */
  withoutBasic?: boolean;
};

/** The Profile tab of a person's page: the basic details, contacts, note, personal information and the company's own fields, read as text, or as boxes while the person is edited in place. */
export function PersonProfile({
  employee,
  setup,
  seesPersonal,
  editing,
  root,
  draft,
  onChange,
  tried,
  refusedOwn,
  refusedPersonal,
  newer,
  today,
  onOpenCode,
  danger,
  withoutBasic,
}: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { fields, customFields } = staffConfig(setup);
  // Read on a phone, a field with no value leaves the page: a row of dashes reads as broken, and the edit shows every box.
  const phone = usePhone();
  const lean = phone && !editing;
  const kept = (value: string) => !lean || value !== '';
  const latest = (key: string) =>
    newer[key] === undefined ? undefined : t('person.latest', { value: newer[key] });
  const text = (
    key: Exclude<keyof Draft, 'own' | 'personal'>,
    label: string,
    extra: { max?: number } = {},
  ) => (
    <TextInput
      label={label}
      maxLength={extra.max}
      description={latest(key)}
      value={draft[key]}
      onChange={(event) => onChange({ [key]: event.currentTarget.value })}
    />
  );
  const phoneBox = (key: 'phone' | 'personalPhone', label: string) => (
    <PhoneInput
      label={label}
      description={latest(key)}
      value={draft[key]}
      onChange={(digits) => onChange({ [key]: digits })}
      showError={tried}
    />
  );
  const department = departmentOf(employee.department, setup.departments);
  const unit = (key: 'department' | 'position', label: string, units: readonly StaffUnit[]) =>
    root ? (
      <Select
        label={label}
        searchable
        value={draft[key]}
        description={latest(key)}
        onChange={(value) => onChange({ [key]: value as string })}
        data={[
          { value: '', label: t('person.noneChosen') },
          ...units.map((one) => ({ value: one.id, label: one.name })),
        ]}
      />
    ) : (
      <TextInput label={label} readOnly value={unitName(employee[key], units) ?? ''} />
    );
  // A day as the language writes it; what is not a day is shown as it stands.
  const day = (value: string) => (dayIsValid(value) ? shownDay(value, language) : value);

  // What each folded section holds, for its grey line: the number, the note's first line, a count of facts.
  const contactLine = phoneShown(draft.phone || (fields.personalPhone ? draft.personalPhone : ''));
  // The numbers the row reads: its grey line says the one there is whole, so the open row says it once.
  const numbersHeld = [draft.phone, fields.personalPhone ? draft.personalPhone : ''].filter(
    (number) => number !== '',
  ).length;
  const [noteFirst = '', ...noteRest] = draft.note.trim().split('\n');
  const noteLine = noteRest.length > 0 && noteFirst !== '' ? `${noteFirst}…` : noteFirst;
  const ownCount = customFields.filter(
    (field) => ownValueShown(field, draft.own[field.key], language) !== '',
  ).length;

  const basic = (
    <SectionCard
      fold="basic"
      icon={<IconUser size={ICON_SIZES.inline} />}
      title={t('person.basic')}
    >
      {editing ? (
        <FieldPair>
          <TextInput
            label={t('person.name')}
            required
            description={latest('name')}
            value={draft.name}
            onChange={(event) => onChange({ name: event.currentTarget.value })}
          />
          {fields.shortName && text('shortName', t('person.shortName'), { max: SHORT_NAME_MAX })}
          {phone ? (
            // as reading draws it (the sign-in tab): the code and, at its row's end, its change
            <DetailField
              label={t('person.code')}
              value={employee.code}
              act={
                root && !employee.archived && onOpenCode
                  ? { words: t('person.openCode'), onPress: onOpenCode }
                  : undefined
              }
            />
          ) : (
            <Stack gap="xs" align="flex-start">
              <DetailField label={t('person.code')} value={employee.code} />
              {root && !employee.archived && onOpenCode && (
                <ActionButton meaning="quiet" onClick={onOpenCode}>
                  {t('person.openCode')}
                </ActionButton>
              )}
            </Stack>
          )}
          {setup.departments.length > 0 &&
            unit('department', t('person.department'), setup.departments)}
          {setup.positions.length > 0 && unit('position', t('person.position'), setup.positions)}
        </FieldPair>
      ) : (
        <FieldPair>
          <DetailField label={t('person.name')} value={employee.name} />
          {fields.shortName && (
            <DetailField label={t('person.shortName')} value={employee.shortName} />
          )}
          <DetailField label={t('person.code')} value={employee.code} />
          {setup.departments.length > 0 && (
            <DetailField
              label={t('person.department')}
              value={
                department ? (
                  <UnitWords
                    department={department.name}
                    slot={department.slot}
                    locked={employee.archived}
                  />
                ) : undefined
              }
            />
          )}
          {setup.positions.length > 0 && (
            <DetailField
              label={t('person.position')}
              value={unitName(employee.position, setup.positions) ?? ''}
            />
          )}
        </FieldPair>
      )}
    </SectionCard>
  );

  const contact = (
    <SectionCard
      fold="contacts"
      once={numbersHeld <= 1}
      icon={<IconPhone size={ICON_SIZES.inline} />}
      title={t('person.contacts')}
      line={contactLine}
    >
      {editing ? (
        <FieldPair>
          {phoneBox('phone', t('person.phone'))}
          {fields.personalPhone && phoneBox('personalPhone', t('person.personalPhone'))}
        </FieldPair>
      ) : (
        <FieldPair>
          {kept(draft.phone) && (
            <DetailField label={t('person.phone')}>
              <PhoneText phone={draft.phone} />
            </DetailField>
          )}
          {fields.personalPhone && kept(draft.personalPhone) && (
            <DetailField label={t('person.personalPhone')}>
              <PhoneText phone={draft.personalPhone} />
            </DetailField>
          )}
          {lean && draft.phone === '' && (!fields.personalPhone || draft.personalPhone === '') && (
            <NothingYet />
          )}
        </FieldPair>
      )}
    </SectionCard>
  );

  const note = (
    <SectionCard
      fold="note"
      once
      icon={<IconNote size={ICON_SIZES.inline} />}
      title={t('person.note')}
      line={noteLine}
    >
      {editing ? (
        <Textarea
          aria-label={t('person.note')}
          description={latest('note')}
          value={draft.note}
          onChange={(event) => onChange({ note: event.currentTarget.value })}
        />
      ) : draft.note === '' && lean ? (
        <NothingYet />
      ) : (
        // the section's title says it is the note: its text stands under it with no label of its own
        <Text {...(phone ? TYPE.fieldValuePhone : { size: 'sm' })}>
          {draft.note === '' ? '—' : draft.note}
        </Text>
      )}
    </SectionCard>
  );

  const personalNewer = Object.fromEntries(
    Object.entries(newer)
      .filter(([key]) => key.startsWith('personal.'))
      .map(([key]) => [key.slice('personal.'.length), latest(key)]),
  ) as Partial<Record<PersonalKey, string>>;
  const personal: PersonalTexts = draft.personal;
  const expires = dayIsValid(personal.licenceExpires)
    ? licenceMark(personal.licenceExpires, today)
    : null;
  const licenceLine =
    personal.licenceNumber !== '' && personal.licenceClass !== ''
      ? t('person.licenceShown', { number: personal.licenceNumber, class: personal.licenceClass })
      : personal.licenceNumber || personal.licenceClass;
  const licenceKept = kept(licenceLine) || kept(personal.licenceExpires);
  const personalCount = [
    fields.idCard && personal.idCard !== '',
    fields.licence && licenceLine !== '',
    fields.licence && personal.licenceExpires !== '',
    fields.startDate && personal.startDate !== '',
    fields.birthDate && personal.birthDate !== '',
    fields.address && personal.address !== '',
  ].filter(Boolean).length;
  const personalFilled =
    (fields.idCard && personal.idCard !== '') ||
    (fields.licence && (licenceLine !== '' || personal.licenceExpires !== '')) ||
    (fields.startDate && personal.startDate !== '') ||
    (fields.birthDate && personal.birthDate !== '') ||
    (fields.address && personal.address !== '');
  const personalRead = (
    <SectionCard
      fold="personal"
      once={personalCount === 0}
      icon={<IconId size={ICON_SIZES.inline} />}
      title={t('fields.personalCard')}
      line={
        personalCount > 0
          ? t(personalCount === 1 ? 'person.heldCountOne' : 'person.heldCount', {
              count: personalCount,
            })
          : ''
      }
    >
      <Stack gap="md">
        {((fields.idCard && kept(personal.idCard)) ||
          (fields.birthDate && kept(personal.birthDate))) && (
          <FieldPair>
            {fields.idCard && kept(personal.idCard) && (
              <DetailField label={t('fields.idCard')} value={idShown(personal.idCard)} />
            )}
            {fields.birthDate && kept(personal.birthDate) && (
              <DetailField label={t('fields.birthDate')} value={day(personal.birthDate)} />
            )}
          </FieldPair>
        )}
        {fields.licence && licenceKept && (
          <FieldPair>
            {kept(licenceLine) && (
              <DetailField label={t('fields.licenceNumber')} value={licenceLine} />
            )}
            {kept(personal.licenceExpires) && (
              <DetailField
                label={t('fields.licenceExpires')}
                value={day(personal.licenceExpires)}
                mark={
                  expires === null
                    ? undefined
                    : expires.kind === 'ended'
                      ? { text: t('person.licenceExpired'), meaning: 'danger' }
                      : {
                          text: t('person.licenceLeft', { count: expires.days }),
                          meaning: 'warning',
                        }
                }
              />
            )}
          </FieldPair>
        )}
        {((fields.startDate && kept(personal.startDate)) ||
          (fields.address && kept(personal.address))) && (
          <FieldPair>
            {fields.startDate && kept(personal.startDate) && (
              <DetailField label={t('fields.startDate')} value={day(personal.startDate)} />
            )}
            {fields.address && kept(personal.address) && (
              <DetailField label={t('fields.address')} value={personal.address} />
            )}
          </FieldPair>
        )}
        {lean && !personalFilled && <NothingYet />}
      </Stack>
    </SectionCard>
  );

  const own = customFields.length > 0 && (
    <SectionCard
      fold="own"
      once={ownCount === 0}
      icon={<IconBuilding size={ICON_SIZES.inline} />}
      title={t('person.ownFields')}
      line={
        ownCount > 0
          ? t(ownCount === 1 ? 'person.heldCountOne' : 'person.heldCount', { count: ownCount })
          : ''
      }
    >
      {editing ? (
        customFields.map((field) => (
          <OwnFieldInput
            key={field.key}
            field={field}
            value={draft.own[field.key]}
            refused={refusedOwn.includes(field.key)}
            readOnly={false}
            newer={latest(`own.${field.key}`)}
            onChange={(value) => onChange({ own: { ...draft.own, [field.key]: value } })}
          />
        ))
      ) : (
        <FieldPair>
          {customFields
            .map((field) => ({
              field,
              value: ownValueShown(field, draft.own[field.key], language),
            }))
            .filter(({ value }) => kept(value))
            .map(({ field, value }) => (
              <DetailField
                key={field.key}
                label={field.label[language]}
                value={value}
                badge={field.kind === 'choice'}
              />
            ))}
          {lean &&
            customFields.every(
              (field) => ownValueShown(field, draft.own[field.key], language) === '',
            ) && <NothingYet />}
        </FieldPair>
      )}
    </SectionCard>
  );

  const sidePart = (
    <>
      {seesPersonal &&
        (editing ? (
          <PersonalCard
            fold="personal"
            fields={fields}
            texts={personal}
            refused={refusedPersonal}
            readOnly={false}
            newer={personalNewer}
            onChange={(next) => onChange({ personal: { ...personal, ...next } })}
          />
        ) : (
          personalRead
        ))}
      {own}
      {danger}
    </>
  );
  // On a phone the sections are the rows of one ruled list: no gap between the columns or the rows.
  if (phone) {
    return (
      <Stack gap={0}>
        {!withoutBasic && basic}
        {contact}
        {note}
        {sidePart}
      </Stack>
    );
  }
  return (
    <DetailColumns
      main={
        <Stack gap="lg">
          {!withoutBasic && basic}
          {contact}
          {note}
        </Stack>
      }
      side={seesPersonal || own || danger ? <Stack gap="lg">{sidePart}</Stack> : undefined}
    />
  );
}
