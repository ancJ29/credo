import {
  can,
  type EmployeeDoc,
  employeeCodeIsValid,
  SHORT_NAME_MAX,
  staffConfig,
} from '@credo/shared';
import { NativeSelect, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconLogin, IconNote, IconPhone, IconUser } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { DetailCard, FieldPair } from '../../parts/DetailCards';
import { Loaded } from '../../frame/Loaded';
import {
  OwnFieldInput,
  type OwnTexts,
  mergeExtra,
  ownStored,
  refusedFields,
} from '../../parts/ownFields';
import {
  keepsPersonal,
  NO_PERSONAL,
  PersonalCard,
  type PersonalTexts,
  personalToSend,
  refusedPersonal,
} from '../../parts/personalFields';
import { type PageProps, refusal, useLoad } from '../../page';
import { putDoc } from '../../copies';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageHeader } from '../../components/organisms/PageHeader';

const READ_ONLY = { input: { fontFamily: 'ui-monospace, monospace' } };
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

/** Adding a person. Whoever may add gives a name, a code (left empty, the next number), a phone, a
 * note and what the company keeps besides; only the root also gives a department and a position,
 * and is then shown the sign-in name and first password once. */
export function AddPersonPage(page: PageProps) {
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
  const [codeShown, setCodeShown] = useState(false);
  /** Held in this state alone: the password is shown once and kept nowhere else. */
  const [made, setMade] = useState<{ employee: EmployeeDoc; password: string } | null>(null);
  const change = (next: Partial<typeof form>) => setForm((was) => ({ ...was, ...next }));
  const setup = loaded.data;
  const { fields, customFields } = staffConfig(setup ?? {});
  // An empty code is the next number, which the BFF counts.
  const codeOk = form.code.trim() === '' || employeeCodeIsValid(form.code);
  // A value refused after a try is said at its field until it fits.
  const refused = codeShown ? refusedFields(customFields, own) : [];
  // The personal card is drawn for whoever may see it, while the company keeps any item.
  const seesPersonal = can(user, 'staff.canSeePersonal') && keepsPersonal(fields);
  const refusedDates = codeShown && seesPersonal ? refusedPersonal(fields, personal) : [];

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setCodeShown(true);
    if (
      !codeOk ||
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
      <Stack gap="lg">
        <PageHeader title={t('addPerson.madeTitle')} />
        <FormMessage kind="success">{t('addPerson.madeIntro')}</FormMessage>
        <DetailCard icon={<IconLogin size={14} />} title={t('addPerson.madeCard')}>
          <FieldPair>
            <TextInput
              label={t('addPerson.signInName')}
              value={made.employee.signIn.name}
              readOnly
              styles={READ_ONLY}
            />
            <TextInput
              label={t('addPerson.firstPassword')}
              value={made.password}
              readOnly
              styles={READ_ONLY}
            />
          </FieldPair>
        </DetailCard>
        <Stack gap="xs" align="flex-start">
          <ActionButton meaning="main" to={`/staff/${made.employee.employee.id}`}>
            {t('addPerson.open')}
          </ActionButton>
          <ActionButton
            meaning="other"
            onClick={() => {
              setMade(null);
              setForm(EMPTY);
              setOwn({});
              setPersonal(NO_PERSONAL);
              setCodeShown(false);
            }}
          >
            {t('addPerson.another')}
          </ActionButton>
        </Stack>
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <div>
        <PageHeader title={t('addPerson.title')} />
        <Text c="dimmed">{t('addPerson.intro')}</Text>
      </div>
      {status === 'failed' && <FormMessage kind="error">{t('addPerson.failed')}</FormMessage>}
      {status === 'taken' && <FormMessage kind="warning">{t('addPerson.taken')}</FormMessage>}
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        <form onSubmit={(event) => void submit(event)}>
          <Stack gap="lg">
            <DetailCard icon={<IconUser size={14} />} title={t('addPerson.basic')}>
              <FieldPair>
                <TextInput
                  label={t('addPerson.name')}
                  required
                  value={form.name}
                  onChange={(event) => change({ name: event.currentTarget.value })}
                />
                {fields.shortName && (
                  <TextInput
                    label={t('addPerson.shortName')}
                    maxLength={SHORT_NAME_MAX}
                    value={form.shortName}
                    onChange={(event) => change({ shortName: event.currentTarget.value })}
                  />
                )}
                <TextInput
                  label={t('addPerson.code')}
                  description={t('addPerson.codeHint')}
                  autoCapitalize="characters"
                  autoComplete="off"
                  error={(codeShown && !codeOk && t('addPerson.codeInvalid')) || status === 'taken'}
                  value={form.code}
                  onChange={(event) => change({ code: event.currentTarget.value })}
                />
                {user.root && setup && (
                  <>
                    <NativeSelect
                      label={t('addPerson.department')}
                      value={form.department}
                      onChange={(event) => change({ department: event.currentTarget.value })}
                      data={[
                        { value: '', label: t('addPerson.noneChosen') },
                        ...setup.departments.map((unit) => ({ value: unit.id, label: unit.name })),
                      ]}
                    />
                    <NativeSelect
                      label={t('addPerson.position')}
                      value={form.position}
                      onChange={(event) => change({ position: event.currentTarget.value })}
                      data={[
                        { value: '', label: t('addPerson.noneChosen') },
                        ...setup.positions.map((unit) => ({ value: unit.id, label: unit.name })),
                      ]}
                    />
                  </>
                )}
              </FieldPair>
            </DetailCard>
            {seesPersonal && (
              <PersonalCard
                fields={fields}
                texts={personal}
                refused={refusedDates}
                readOnly={false}
                onChange={(next) => setPersonal((was) => ({ ...was, ...next }))}
              />
            )}
            <DetailCard icon={<IconPhone size={14} />} title={t('addPerson.contacts')}>
              <FieldPair>
                <TextInput
                  label={t('addPerson.phone')}
                  type="tel"
                  value={form.phone}
                  onChange={(event) => change({ phone: event.currentTarget.value })}
                />
                {fields.personalPhone && (
                  <TextInput
                    label={t('addPerson.personalPhone')}
                    type="tel"
                    value={form.personalPhone}
                    onChange={(event) => change({ personalPhone: event.currentTarget.value })}
                  />
                )}
              </FieldPair>
            </DetailCard>
            <DetailCard icon={<IconNote size={14} />} title={t('addPerson.noteCard')}>
              <Textarea
                label={t('addPerson.note')}
                value={form.note}
                onChange={(event) => change({ note: event.currentTarget.value })}
              />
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
            </DetailCard>
            <ActionButton meaning="main" submit busy={status === 'busy'}>
              {t('addPerson.submit')}
            </ActionButton>
          </Stack>
        </form>
      </Loaded>
    </Stack>
  );
}
