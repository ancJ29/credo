import {
  avatarLetters,
  can,
  dayIsValid,
  type EmployeeDoc,
  type Language,
  type StaffSetup,
  staffConfig,
  phoneShown,
} from '@credo/shared';
import { IconKey, IconPencil, IconQrcode } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Sheet, type SheetAct, type SheetSection } from '../components/organisms/Sheet';
import { ICON_SIZES } from '../design-system/tokens';
import { shownDay } from '../day';
import { ownValueShown } from '../ownValue';
import { UnitWords } from '../components/atoms/UnitWords';
import type { PageProps } from '../page';
import { actsOf } from '../staffActs';
import {
  departmentOf,
  idShown,
  licenceMark,
  phoneOf,
  personalPhoneOf,
  shortNameShown,
  unitName,
} from '../staffNames';
import { keepsPersonal, personalTextsOf } from './personalFields';

/** What a quick view's acts ask of the list: the dialog an act opens (the quick view closes first), or the person's page. */
export type QuickAct = 'edit' | 'password' | 'qr' | 'open';

/** A person's quick view over the staff list, from the staff copy and with no call of its own: their avatar, name, status, the short name (where it says more than the given name) and code, the acts that may be done (edit, password, QR code), their contact, personal information, own fields and sign-in, and at its foot the full page. */
export function QuickView({
  page,
  doc,
  setup,
  onClose,
  onAct,
}: {
  page: PageProps;
  doc: EmployeeDoc;
  setup: StaffSetup;
  onClose: () => void;
  onAct: (act: QuickAct) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { employee } = doc;
  const { fields, customFields } = staffConfig(setup);
  const may = actsOf(page.user, employee, fields);
  const department = departmentOf(employee.department, setup.departments);
  const phone = phoneOf(employee);
  const day = (value: string) => (dayIsValid(value) ? shownDay(value, language) : value);
  const act = (what: QuickAct, label: string, icon: SheetAct['icon']): SheetAct => ({
    label,
    icon,
    onClick: () => onAct(what),
  });
  const personal = personalTextsOf(employee);
  const expires = dayIsValid(personal.licenceExpires)
    ? licenceMark(personal.licenceExpires, page.today())
    : null;
  const licence =
    personal.licenceNumber !== '' && personal.licenceClass !== ''
      ? t('person.licenceShown', { number: personal.licenceNumber, class: personal.licenceClass })
      : personal.licenceNumber || personal.licenceClass;
  const sections: SheetSection[] = [
    {
      title: t('staff.sectionContact'),
      fields: [
        { label: t('person.phone'), value: phoneShown(phone) },
        ...(fields.personalPhone
          ? [{ label: t('person.personalPhone'), value: phoneShown(personalPhoneOf(employee)) }]
          : []),
      ],
    },
    ...(can(page.user, 'staff.canSeePersonal') && keepsPersonal(fields)
      ? [
          {
            title: t('staff.sectionPersonal'),
            fields: [
              ...(fields.idCard
                ? [{ label: t('fields.idCard'), value: idShown(personal.idCard) }]
                : []),
              ...(fields.birthDate
                ? [{ label: t('fields.birthDate'), value: day(personal.birthDate) }]
                : []),
              ...(fields.licence
                ? [
                    { label: t('fields.licenceNumber'), value: licence },
                    {
                      label: t('fields.licenceExpires'),
                      value: day(personal.licenceExpires),
                      mark:
                        expires === null
                          ? undefined
                          : expires.kind === 'ended'
                            ? { text: t('person.licenceExpired'), meaning: 'danger' as const }
                            : {
                                text: t('person.licenceLeft', { count: expires.days }),
                                meaning: 'warning' as const,
                              },
                    },
                  ]
                : []),
              ...(fields.startDate
                ? [{ label: t('fields.startDate'), value: day(personal.startDate) }]
                : []),
              ...(fields.address ? [{ label: t('fields.address'), value: personal.address }] : []),
            ],
          },
        ]
      : []),
    ...(customFields.length > 0
      ? [
          {
            title: t('staff.sectionOwn'),
            fields: customFields.map((field) => ({
              label: field.label[language],
              value: ownValueShown(field, employee.extra[field.key], language),
              badge: field.kind === 'choice',
            })),
          },
        ]
      : []),
    {
      title: t('staff.sectionSignIn'),
      fields: [
        { label: t('person.code'), value: employee.code },
        {
          label: t('staff.password'),
          value: t(doc.signIn.ready ? 'staff.passwordSet' : 'staff.passwordNone'),
        },
      ],
    },
  ];
  // Lean, as a phone's record reads: only the fields that hold a value, and no section left with none.
  const lean = sections
    .map((section) => ({
      ...section,
      fields: section.fields.filter(({ value }) => value !== undefined && value !== ''),
    }))
    .filter(({ fields: kept }) => kept.length > 0);
  return (
    <Sheet
      opened
      onClose={onClose}
      lead={
        fields.avatar ? (
          <PersonAvatar
            name={employee.name}
            letters={avatarLetters(employee.name)}
            slot={department?.slot ?? null}
            locked={employee.archived}
            place="page"
          />
        ) : undefined
      }
      title={employee.name}
      tags={<StatusBadge status={employee.archived ? 'inactive' : 'active'} />}
      line={
        <UnitWords
          before={[shortNameShown(employee), employee.code].filter(Boolean).join(' · ')}
          department={department?.name ?? null}
          slot={department?.slot}
          position={unitName(employee.position, setup.positions)}
          locked={employee.archived}
        />
      }
      acts={[
        ...(may.edit
          ? [act('edit', t('person.edit'), <IconPencil size={ICON_SIZES.button} />)]
          : []),
        ...(may.password
          ? [act('password', t('person.openPassword'), <IconKey size={ICON_SIZES.button} />)]
          : []),
        ...(may.qr ? [act('qr', t('person.openQr'), <IconQrcode size={ICON_SIZES.button} />)] : []),
      ]}
      sections={lean}
      foot={{
        main: { label: t('staff.openFull'), onClick: () => onAct('open') },
      }}
    />
  );
}
