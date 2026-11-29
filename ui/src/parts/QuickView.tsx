import {
  avatarLetters,
  can,
  dayIsValid,
  type EmployeeDoc,
  fieldValueShown,
  type Language,
  type StaffSetup,
  staffConfig,
} from '@credo/shared';
import { IconLock, IconPencil, IconPhone, IconQrcode } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Tag } from '../components/atoms/Tag';
import { Sheet, type SheetAct, type SheetSection } from '../components/organisms/Sheet';
import { ICON_SIZES } from '../design-system/tokens';
import { shownDay } from '../day';
import type { PageProps } from '../page';
import { actsOf } from '../staffActs';
import {
  idShown,
  licenceMark,
  phoneOf,
  phoneShown,
  personalPhoneOf,
  unitName,
} from '../staffNames';
import { keepsPersonal, personalTextsOf } from './personalFields';

/** What a quick view's acts ask of the list: the dialog an act opens (the quick view closes first), or the person's page. */
export type QuickAct = 'edit' | 'password' | 'qr' | 'switch' | 'open';

/** A person's quick view over the staff list, from the staff copy and with no call of its own: their avatar, name, short name, status and code, the acts that may be done (edit, password, QR code, call), their contact, personal information, own fields and sign-in, and at its foot switching off or back on and the full page. */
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
              value:
                field.kind === 'date' && employee.extra[field.key]
                  ? day(String(employee.extra[field.key]))
                  : fieldValueShown(field, employee.extra[field.key], language),
            })),
          },
        ]
      : []),
    {
      title: t('staff.sectionSignIn'),
      fields: [
        { label: t('person.signInName'), value: employee.code },
        {
          label: t('staff.password'),
          value: t(doc.signIn.ready ? 'staff.passwordSet' : 'staff.passwordNone'),
        },
      ],
    },
  ];
  return (
    <Sheet
      opened
      onClose={onClose}
      lead={
        fields.avatar ? (
          <PersonAvatar
            name={employee.name}
            letters={avatarLetters(employee.name, employee.shortName)}
            place="page"
          />
        ) : undefined
      }
      title={employee.name}
      tags={
        <>
          {employee.shortName && <Tag>{employee.shortName}</Tag>}
          <StatusBadge status={employee.archived ? 'inactive' : 'active'} />
        </>
      }
      line={[
        employee.code,
        unitName(employee.department, setup.departments),
        unitName(employee.position, setup.positions),
      ]
        .filter(Boolean)
        .join(' · ')}
      acts={[
        ...(may.edit
          ? [act('edit', t('person.edit'), <IconPencil size={ICON_SIZES.button} />)]
          : []),
        ...(may.password
          ? [act('password', t('person.openPassword'), <IconLock size={ICON_SIZES.button} />)]
          : []),
        ...(may.qr ? [act('qr', t('person.openQr'), <IconQrcode size={ICON_SIZES.button} />)] : []),
        ...(phone
          ? [
              {
                label: t('staff.call'),
                icon: <IconPhone size={ICON_SIZES.button} />,
                href: `tel:${phone.replace(/[\s.-]/g, '')}`,
              },
            ]
          : []),
      ]}
      sections={sections}
      foot={{
        main: { label: t('staff.openFull'), onClick: () => onAct('open') },
        start: may.switch
          ? {
              label: t(employee.archived ? 'person.switchOn' : 'person.switchOff'),
              onClick: () => onAct('switch'),
              danger: !employee.archived,
            }
          : undefined,
      }}
    />
  );
}
