import {
  can,
  type EmployeeDoc,
  employeeCodeIsValid,
  phoneFits,
  SHORT_NAME_MAX,
  staffConfig,
} from '@credo/shared';
import { Select, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Fold } from '../components/atoms/Fold';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { CopyText } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';
import { TYPE } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { putDoc } from '../copies';
import { type PageProps, refusal, useLoad } from '../page';
import { FieldPair } from './DetailCards';
import { mergeExtra, OwnFieldInput, type OwnTexts, ownStored, refusedFields } from './ownFields';
import {
  keepsPersonal,
  NO_PERSONAL,
  PersonalCard,
  type PersonalTexts,
  personalToSend,
  refusedPersonal,
} from './personalFields';

const EMPTY = {
  name: '',
  shortName: '',
  code: '',
  phone: '',
  personalPhone: '',
  note: '',
  department: '',
  position: '',
};

/** Adding a person, in a dialog over the list. Whoever may add gives a name, a code (left empty, the next number) and a phone, and, folded under “More information”, a short name, a second phone, personal information, the company’s own fields and a note, each only while the company keeps it; only the root also gives a department and a position, and is then shown the sign-in name and first password once, with a copy button each, and the way to open the person or add another. Anyone else goes to the person’s page. */
export function AddPersonDialog({ page, onClose }: { page: PageProps; onClose: () => void }) {
  const { api, user } = page;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  // Whoever may add reads the setup when they may see the staff: the fields the company keeps are in
  // it; the departments and positions are chosen by the root alone.
  const reads = can(user, 'staff.canView');
  const loaded = useLoad(
    ['staff-setup', reads],
    async () => (reads ? (await api.getStaffSetup()).setup : null),
    page,
  );
  const [form, setForm] = useState(EMPTY);
  const [own, setOwn] = useState<OwnTexts>({});
  const [personal, setPersonal] = useState<PersonalTexts>(NO_PERSONAL);
  const [status, setStatus] = useState<'idle' | 'busy' | 'failed' | 'taken'>('idle');
  const [tried, setTried] = useState(false);
  /** Held in this state alone: the password is shown once and kept nowhere else. */
  const [made, setMade] = useState<{ employee: EmployeeDoc; password: string } | null>(null);
  const change = (next: Partial<typeof form>) => setForm((was) => ({ ...was, ...next }));
  const setup = loaded.data;
  const { fields, customFields } = staffConfig(setup ?? {});
  // An empty code is the next number, which the BFF counts.
  const codeOk = form.code.trim() === '' || employeeCodeIsValid(form.code);
  // A value refused after a try is said at its field until it fits.
  const refused = tried ? refusedFields(customFields, own) : [];
  // The personal card is drawn for whoever may see it, while the company keeps any item.
  const seesPersonal = can(user, 'staff.canSeePersonal') && keepsPersonal(fields);
  const refusedDates = tried && seesPersonal ? refusedPersonal(fields, personal) : [];

  async function submit() {
    setTried(true);
    if (
      !codeOk ||
      !phoneFits(form.phone) ||
      (fields.personalPhone && !phoneFits(form.personalPhone)) ||
      refusedFields(customFields, own).length > 0 ||
      (seesPersonal && refusedPersonal(fields, personal).length > 0)
    ) {
      return;
    }
    setStatus('busy');
    try {
      const typedPersonal = seesPersonal ? personalToSend(fields, personal) : {};
      const extra = mergeExtra(
        {},
        {
          phone: form.phone.trim() || undefined,
          ...(fields.personalPhone
            ? { personalPhone: form.personalPhone.trim() || undefined }
            : {}),
          note: form.note.trim() || undefined,
          ...ownStored(customFields, own),
        },
      );
      const result = await api.addEmployee({
        name: form.name,
        ...(form.code.trim() ? { code: form.code } : {}),
        extra,
        ...(fields.shortName && form.shortName.trim() ? { shortName: form.shortName.trim() } : {}),
        ...(Object.keys(typedPersonal).length > 0 ? { personal: typedPersonal } : {}),
        ...(user.root
          ? { departmentId: form.department || null, positionId: form.position || null }
          : {}),
      });
      if (result.kind === 'taken') return setStatus('taken');
      setStatus('idle');
      const { employee, password } = result.reply;
      // The staff copy takes the person in, so the list shows them at its next visit without a read.
      putDoc(client, 'staff', employee);
      if (password === null) void navigate(`/staff/${employee.employee.id}`);
      else setMade({ employee, password });
    } catch (error) {
      refusal(error, page);
      setStatus('failed');
    }
  }

  if (made) {
    return (
      <Dialog
        opened
        onClose={onClose}
        title={t('addPerson.madeTitle')}
        acts={{
          main: {
            label: t('addPerson.open'),
            onClick: () => void navigate(`/staff/${made.employee.employee.id}`),
          },
          others: [
            {
              label: t('addPerson.another'),
              onClick: () => {
                setMade(null);
                setForm(EMPTY);
                setOwn({});
                setPersonal(NO_PERSONAL);
                setTried(false);
              },
            },
          ],
        }}
      >
        <Stack>
          <Text>{t('addPerson.madeIntro')}</Text>
          <CopyText
            value={made.employee.signIn.name}
            label={t('operator.copy')}
            about={t('addPerson.signInName')}
            field={t('addPerson.signInName')}
          />
          <CopyText
            value={made.password}
            label={t('operator.copy')}
            about={t('addPerson.firstPassword')}
            field={t('addPerson.firstPassword')}
          />
        </Stack>
      </Dialog>
    );
  }

  // What the fold holds in this company, in words: the short name, the second phone, the personal
  // information and its own fields where it keeps them, and the note.
  const held = [
    ...(fields.shortName ? [t('addPerson.shortName')] : []),
    ...(fields.personalPhone ? [t('addPerson.personalPhone')] : []),
    ...(seesPersonal ? [t('fields.personalCard')] : []),
    ...(customFields.length > 0 ? [t('person.ownFields')] : []),
    t('addPerson.note'),
  ];

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('addPerson.title')}
      subject={t('addPerson.intro')}
      problem={
        status === 'failed'
          ? t('addPerson.failed')
          : status === 'taken'
            ? t('addPerson.taken')
            : undefined
      }
      acts={{
        main: {
          label: t('addPerson.submit'),
          onClick: () => void submit(),
          busy: status === 'busy',
          disabled: loaded.status !== 'ready',
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        <Stack>
          <TextInput
            label={t('addPerson.name')}
            required
            value={form.name}
            onChange={(event) => change({ name: event.currentTarget.value })}
          />
          <TextInput
            label={t('addPerson.code')}
            description={t('addPerson.codeHint')}
            autoCapitalize="characters"
            autoComplete="off"
            error={(tried && !codeOk && t('addPerson.codeInvalid')) || status === 'taken'}
            value={form.code}
            onChange={(event) => change({ code: event.currentTarget.value })}
          />
          <PhoneInput
            label={t('addPerson.phone')}
            value={form.phone}
            onChange={(phone) => change({ phone })}
            showError={tried}
          />
          {user.root && setup && (
            <FieldPair>
              <Select
                label={t('addPerson.department')}
                searchable
                value={form.department}
                onChange={(value) => change({ department: value as string })}
                data={[
                  { value: '', label: t('staff.noDepartment') },
                  ...setup.departments.map((unit) => ({ value: unit.id, label: unit.name })),
                ]}
              />
              <Select
                label={t('addPerson.position')}
                searchable
                value={form.position}
                onChange={(value) => change({ position: value as string })}
                data={[
                  { value: '', label: t('staff.noPosition') },
                  ...setup.positions.map((unit) => ({ value: unit.id, label: unit.name })),
                ]}
              />
            </FieldPair>
          )}
          {user.root && <Text {...TYPE.caption}>{t('addPerson.passwordNote')}</Text>}
          <Fold title={t('addPerson.more')} line={held.join(', ')}>
            <Stack>
              {fields.shortName && (
                <TextInput
                  label={t('addPerson.shortName')}
                  maxLength={SHORT_NAME_MAX}
                  value={form.shortName}
                  onChange={(event) => change({ shortName: event.currentTarget.value })}
                />
              )}
              {fields.personalPhone && (
                <PhoneInput
                  label={t('addPerson.personalPhone')}
                  value={form.personalPhone}
                  onChange={(personalPhone) => change({ personalPhone })}
                  showError={tried}
                />
              )}
              {seesPersonal && (
                <PersonalCard
                  fields={fields}
                  texts={personal}
                  refused={refusedDates}
                  readOnly={false}
                  plain
                  onChange={(next) => setPersonal((was) => ({ ...was, ...next }))}
                />
              )}
              {customFields.map((field) => (
                <OwnFieldInput
                  key={field.key}
                  field={field}
                  value={own[field.key] ?? ''}
                  refused={refused.includes(field.key)}
                  readOnly={false}
                  onChange={(value) => setOwn((was) => ({ ...was, [field.key]: value }))}
                />
              ))}
              <Textarea
                label={t('addPerson.note')}
                value={form.note}
                onChange={(event) => change({ note: event.currentTarget.value })}
              />
            </Stack>
          </Fold>
        </Stack>
      </Loaded>
    </Dialog>
  );
}
