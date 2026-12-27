import {
  type CustomField,
  type Employee,
  type Language,
  normalisePhone,
  type PersonalItem,
  phoneShown,
  type StaffSetup,
  staffConfig,
  type UserView,
} from '@credo/shared';
import type { ParseKeys, TFunction } from 'i18next';
import { UnitWords } from '../components/atoms/UnitWords';
import { ValueBadge } from '../components/atoms/ValueBadge';
import type { ListColumn } from '../listColumns';
import { ownValueShown } from '../ownValue';
import {
  PERSONAL_BOXES,
  PERSONAL_WORDS,
  personalShown,
  personalTextsOf,
  seesPersonal,
} from '../sees';
import { holdsUnits, noteOf, personalPhoneOf, phoneOf, unitOf } from '../staffNames';
import { ownColumnWidth, OWN_LEAST } from './ownFields';

/** The key of a company's own field as a column: the same as its filter's, so a width kept for it and the heading's menu find it. */
export const ownColumnKey = (field: Pick<CustomField, 'key'>) => `field-${field.key}`;

/** A column of the facts a person's page holds in text of any length: it gives way and cuts a long value. */
const TEXT_WIDTH = 180;

/** What a column needs once the person shows more than the default (`sizedColumns`), in px: a text of any length may be cut but never under 140; a value of a fixed form is whole on one line: a day (04/03/2024) 110, an ID card in its groups 150, a phone 115. */
const FIT = { text: 140, list: 180, day: 110, idCard: 150, phone: 115 } as const;

/** The staff table's every column a person may be offered, declared once as data: which facts of a person this viewer is drawn (the person's page's own rule: department and position where the company holds any, the phone, the second phone and the email where their switches are on, the note, the personal items where the viewer holds the right and the item's switch is on, then every own field of the company), in the order they are drawn, each with its words, its group (the person's page's section names), whether it stands while nobody chose (the department and position, the phone, the own fields the company ticks "shown in the list"), its width and what it draws and the search reads. The table's headings, its cells, the ticks of the choice and the search's words are all read from this. */
export function staffTable({
  user,
  setup,
  language,
  t,
}: {
  user: UserView;
  setup: StaffSetup;
  language: Language;
  t: TFunction;
}) {
  const { fields, customFields } = staffConfig(setup);
  const groups = [
    { key: 'basic', label: t('person.basic') },
    { key: 'contacts', label: t('person.contacts') },
    { key: 'note', label: t('person.note') },
    { key: 'personal', label: t('fields.personalCard') },
    { key: 'own', label: t('person.ownFields') },
  ];
  const text = (
    key: string,
    label: string,
    group: string,
    read: (person: Employee) => string,
    form: { fit: number; whole: boolean; plain?: (person: Employee) => string } = {
      fit: FIT.text,
      whole: false,
    },
  ): ListColumn<Employee> => ({
    key,
    label,
    group,
    byDefault: false,
    width: TEXT_WIDTH,
    least: OWN_LEAST,
    give: true,
    fit: form.fit,
    whole: form.whole,
    words: (person) => [read(person), ...(form.plain ? [form.plain(person)] : [])],
    cell: (person) => read(person) || '—',
  });
  /** A phone column: its number as every screen writes it, on one line. */
  const phoneColumn = (
    key: string,
    label: string,
    read: (person: Employee) => string,
  ): Omit<ListColumn<Employee>, 'byDefault' | 'words'> => ({
    key,
    label,
    group: 'contacts',
    width: 115,
    oneLine: true,
    fit: FIT.phone,
    whole: true,
    cell: (person) => phoneShown(read(person)) || '—',
  });
  /** A personal item as the person's page writes it: one column of the item's `shown` text. */
  const personal = (
    key: 'idCard' | 'birthDate' | 'licence' | 'licenceExpires' | 'startDate' | 'address',
    item: PersonalItem,
    word: ParseKeys,
  ): ListColumn<Employee>[] =>
    fields[item]
      ? [
          text(
            key,
            t(word),
            'personal',
            (person) => personalShown(personalTextsOf(person), { t, language })[key],
            PERSONAL_FORM[key],
          ),
        ]
      : [];
  // A day and an ID card are of a fixed form, whole; the ID card is found as typed too, with no space.
  const PERSONAL_FORM = {
    idCard: {
      fit: FIT.idCard,
      whole: true,
      plain: (person: Employee) => personalTextsOf(person).idCard,
    },
    birthDate: { fit: FIT.day, whole: true },
    licenceExpires: { fit: FIT.day, whole: true },
    startDate: { fit: FIT.day, whole: true },
    licence: { fit: FIT.text, whole: false },
    address: { fit: FIT.text, whole: false },
  };
  const seen = seesPersonal(user, fields);
  const inList = customFields.filter(({ inList: shownInList }) => shownInList).length;
  const columns: ListColumn<Employee>[] = [
    ...(holdsUnits(setup)
      ? [
          {
            key: 'unit',
            label: t('staff.colDepartmentPosition'),
            group: 'basic',
            byDefault: true,
            width: 130,
            least: 110,
            fit: 130,
            // The department and the position stand whole on one line, the column as wide as they need.
            oneLine: true,
            // The department and the position are read by every search.
            words: () => [],
            // A missing department is said in words, the owner's too: a cell has nothing else to say for her.
            cell: (person: Employee) => (
              <UnitWords
                {...unitOf(person, setup, person.archived)}
                noneHidden={setup.departments.length === 0}
              />
            ),
          },
        ]
      : []),
    // The phone is read by every search, with the digits a phone is found by.
    {
      ...phoneColumn('phone', t('staff.colPhone'), phoneOf),
      byDefault: true,
      words: () => [],
    },
    ...(fields.personalPhone
      ? [
          {
            ...phoneColumn('personalPhone', t('person.personalPhone'), personalPhoneOf),
            byDefault: false,
            words: (person: Employee) => [
              phoneShown(personalPhoneOf(person)),
              normalisePhone(personalPhoneOf(person)),
            ],
          },
        ]
      : []),
    ...(fields.email
      ? [text('email', t('person.emailTitle'), 'contacts', ({ email }) => email ?? '')]
      : []),
    text('note', t('person.note'), 'note', noteOf),
    ...(seen
      ? [
          ...personal('idCard', 'idCard', PERSONAL_BOXES.idCard.word),
          ...personal('birthDate', 'birthDate', PERSONAL_BOXES.birthDate.word),
          ...personal('licence', 'licence', PERSONAL_WORDS.licence),
          ...personal('licenceExpires', 'licence', PERSONAL_BOXES.licenceExpires.word),
          ...personal('startDate', 'startDate', PERSONAL_BOXES.startDate.word),
          ...personal('address', 'address', PERSONAL_BOXES.address.word),
        ]
      : []),
    ...customFields.map((field): ListColumn<Employee> => ({
      key: ownColumnKey(field),
      label: field.label[language],
      group: 'own',
      byDefault: field.inList,
      // The company's own columns give way: the room the fixed ones leave at 1200, shared, never under 80.
      width: ownColumnWidth(Math.max(1, inList)),
      // Shown with more beside them: a day whole, a text never under 140, a number or a choice never under its start width.
      fit:
        field.kind === 'date'
          ? FIT.day
          : field.kind === 'choices' || field.kind === 'words'
            ? FIT.list
            : field.kind === 'text'
              ? FIT.text
              : ownColumnWidth(Math.max(1, inList)),
      whole: field.kind === 'date',
      least: OWN_LEAST,
      give: true,
      words: (person) => [ownValueShown(field, person.extra[field.key], language)],
      cell: (person) => {
        const shown = ownValueShown(field, person.extra[field.key], language);
        return field.kind === 'choice' && shown ? <ValueBadge value={shown} /> : shown || '—';
      },
    })),
  ];
  return { columns, groups };
}
