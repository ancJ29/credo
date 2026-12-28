import {
  can,
  type EmployeeDoc,
  employeeCodeIsValid,
  SHORT_NAME_MAX,
  staffConfig,
  nameSchema,
} from '@credo/shared';
import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Fold } from '../components/atoms/Fold';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { CopyCard } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';
import { PHONE_QUERY } from '../design-system/tokens';
import { failedWords } from '../failedWords';
import { Loaded } from '../frame/Loaded';
import { putDoc } from '../copies';
import { staffDraftRefused } from '../profileDraft';
import { type PageProps, useLoad } from '../page';
import { FieldPair } from './DetailCards';
import { mergeExtra, type OwnTexts, ownStored, refusedFields } from '../ownTexts';
import { OwnFieldInput } from './ownFields';
import { personalToSend, refusedPersonal } from '../personalTexts';
import { NO_PERSONAL, type PersonalTexts, seesPersonal } from '../sees';
import { PersonalCard } from './personalFields';
import { InviteDialog } from './InviteDialog';
import { newId } from '../ids';
import { beforeState } from '../useBefore';
import { useMatches } from '../useMatches';
import { useSave } from '../useSave';
import { PickBox } from './PickBox';

const EMPTY = {
  name: '',
  shortName: '',
  code: '',
  phone: '',
  personalPhone: '',
  note: '',
  position: '',
};

/** Adding a person, in a dialog over the list. Whoever may add gives a name, a code (left empty, the next number) and a phone, and, folded under “More information”, a short name, a second phone, personal information, the company’s own fields and a note, each only while the company keeps it; only the root also gives a department and a position, and is then shown the sign-in name and first password once, with a copy button each, and the way to open the person or add another. Anyone else goes to the person’s page. Given `over` it hands the person to the page that waits and never navigates: the message or the sign-in name and password closes with the page's own words, and where there is nothing to show it closes by itself. */
export function AddPersonDialog({
  page,
  onClose,
  start = '',
  over,
}: {
  page: PageProps;
  onClose: () => void;
  /** What the name box starts with: the words typed where the window was opened from. */
  start?: string;
  /** The window stands over a page that waits for the person (an order): it never navigates. `onAdded` is told once the person is in the staff's copy (`already`: saved by an earlier press with other content); `back` is the words of the one act that leaves, once the person is made. Given none, the window is the staff list's, to the letter. */
  over?: { back: string; onAdded: (doc: EmployeeDoc, already: boolean) => void };
}) {
  const { api, user } = page;
  const { t, i18n } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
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
  const [form, setForm] = useState({ ...EMPTY, name: start });
  /** The add's own id, made as the form opens and sent at every press: a press again after a lost answer is the same person. "Add another" makes a new one. */
  const [id, setId] = useState(newId);
  /** The department box: none until one is chosen. */
  const [chosen, setChosen] = useState<string | undefined>();
  const [own, setOwn] = useState<OwnTexts>({});
  const [personal, setPersonal] = useState<PersonalTexts>(NO_PERSONAL);
  const { busy, outcome, detail, run } = useSave<null>(page);
  /** The code typed is someone's already. */
  const [taken, setTaken] = useState(false);
  const [tried, setTried] = useState(false);
  /** Held in this state alone: the password is shown once and kept nowhere else. */
  const [made, setMade] = useState<{ employee: EmployeeDoc; password: string | null } | null>(null);
  const change = (next: Partial<typeof form>) => setForm((was) => ({ ...was, ...next }));
  const setup = loaded.data;
  const { fields, customFields } = staffConfig(setup ?? {});
  // A company that holds the layer every person has and no department and no position: the name is enough, the rest is folded.
  const held = setup?.base !== undefined;
  const short = held && setup.departments.length === 0 && setup.positions.length === 0;
  const department = chosen ?? '';
  // An empty code is the next number, which the BFF counts.
  const codeOk = form.code.trim() === '' || employeeCodeIsValid(form.code);
  const nameOk = nameSchema.safeParse(form.name).success;
  // A value refused after a try is said at its field until it fits.
  const refused = tried ? refusedFields(i18n.language, customFields, own) : [];
  // The personal card is drawn for whoever may see it, while the company keeps any item.
  const sees = seesPersonal(user, fields);
  const refusedDates = tried && sees ? refusedPersonal(fields, personal) : [];

  // A box in the fold that is refused opens it by itself, so the refusal is seen.
  const foldRefused =
    tried &&
    (!codeOk ||
      taken ||
      staffDraftRefused(
        { fields, customFields },
        { phone: form.phone, personalPhone: form.personalPhone, own, personal },
        sees,
        undefined,
        i18n.language,
      ));

  // A message or the credentials are shown where the company gives them; otherwise the window has nothing to say and closes by itself, the person already handed over.
  const invites = held && fields.qr && user.root;
  function overAdded(employee: EmployeeDoc, password: string | null, already: boolean) {
    over!.onAdded(employee, already);
    if (invites || password !== null) setMade({ employee, password });
    else onClose();
  }

  async function submit() {
    setTried(true);
    if (
      !nameOk ||
      !codeOk ||
      staffDraftRefused(
        { fields, customFields },
        { phone: form.phone, personalPhone: form.personalPhone, own, personal },
        sees,
        undefined,
        i18n.language,
      )
    ) {
      return;
    }
    setTaken(false);
    const typedPersonal = sees ? personalToSend(fields, personal) : {};
    const extra = mergeExtra(
      {},
      {
        phone: form.phone.trim() || undefined,
        ...(fields.personalPhone ? { personalPhone: form.personalPhone.trim() || undefined } : {}),
        note: form.note.trim() || undefined,
        ...ownStored(i18n.language, customFields, own),
      },
    );
    const done = await run(() =>
      api.addEmployee({
        id,
        name: form.name,
        ...(form.code.trim() ? { code: form.code } : {}),
        extra,
        ...(fields.shortName && form.shortName.trim() ? { shortName: form.shortName.trim() } : {}),
        ...(Object.keys(typedPersonal).length > 0 ? { personal: typedPersonal } : {}),
        ...(user.root
          ? { departmentId: department || null, positionId: form.position || null }
          : {}),
      }),
    );
    if (done?.kind === 'taken') setTaken(true);
    else if (done?.kind === 'already') {
      // Saved by an earlier press with other content: the copy takes the person as they are, and their page says so.
      putDoc(client, 'staff', done.current);
      if (over) overAdded(done.current, null, true);
      else
        void navigate(
          `/staff/${done.current.employee.id}`,
          beforeState(user.root ? 'both' : 'saved'),
        );
    } else if (done) {
      const { employee, password, copy } = done.reply;
      // The staff copy takes the person in, so the list shows them at its next visit without a read.
      putDoc(client, 'staff', employee, copy);
      // The root's add answers a password: none is this press meeting its own earlier one, whose password was shown once.
      if (over) overAdded(employee, password, false);
      else if (password === null) {
        void navigate(
          `/staff/${employee.employee.id}`,
          user.root ? beforeState('password') : undefined,
        );
      } else setMade({ employee, password });
    }
  }

  const another = () => {
    setId(newId());
    setMade(null);
    setForm(EMPTY);
    setChosen(undefined);
    setOwn({});
    setPersonal(NO_PERSONAL);
    setTried(false);
  };

  // A company that holds the layer, with the QR switch on: the owner is given the message to send, in place of the answer.
  if (made && invites) {
    return (
      <InviteDialog
        page={page}
        person={made.employee.employee}
        added={{
          signInName: made.employee.signIn.name,
          password: made.password,
          next: over
            ? { label: over.back, onClick: onClose }
            : { label: t('addPerson.another'), onClick: another },
          done: !over,
        }}
        onClose={onClose}
      />
    );
  }

  if (made) {
    return (
      <Dialog
        opened
        onClose={onClose}
        // The password is shown once: the window is shut by its own buttons alone.
        hold
        title={t('addPerson.madeTitle')}
        acts={
          over
            ? { main: { label: over.back, onClick: onClose } }
            : {
                main: {
                  label: t('addPerson.open'),
                  onClick: () => void navigate(`/staff/${made.employee.employee.id}`),
                },
                others: [
                  { label: t('parts.done'), onClick: onClose },
                  { label: t('addPerson.another'), onClick: another },
                ],
              }
        }
      >
        <Stack>
          <Text>{t('addPerson.madeIntro')}</Text>
          <CopyCard
            rows={[
              {
                value: made.employee.signIn.name,
                label: t('operator.copy'),
                about: t('addPerson.signInName'),
                field: t('addPerson.signInName'),
              },
              {
                value: made.password!,
                label: t('operator.copy'),
                about: t('addPerson.firstPassword'),
                field: t('addPerson.firstPassword'),
              },
            ]}
          />
        </Stack>
      </Dialog>
    );
  }

  const codeBox = (
    <TextInput
      label={t('addPerson.code')}
      autoCapitalize="characters"
      autoComplete="off"
      error={(tried && !codeOk && t('addPerson.codeInvalid')) || taken}
      value={form.code}
      onChange={(event) => change({ code: event.currentTarget.value })}
    />
  );
  const phoneBox = (
    <PhoneInput
      label={t('addPerson.phone')}
      value={form.phone}
      onChange={(phone) => change({ phone })}
      showError={tried}
    />
  );
  const departmentBox = (
    <PickBox
      label={t('addPerson.department')}
      searchable
      allowDeselect={false}
      value={department}
      onChange={(value) => setChosen(value as string)}
      data={[
        { value: '', label: t('staff.noDepartment') },
        ...(setup?.departments ?? []).map((unit) => ({ value: unit.id, label: unit.name })),
      ]}
    />
  );

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('addPerson.title')}
      problem={
        taken
          ? t('addPerson.taken')
          : outcome
            ? failedWords(t, t('addPerson.failed'), detail)
            : undefined
      }
      acts={{
        main: {
          label: t('addPerson.submit'),
          onClick: () => void submit(),
          busy,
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
            error={tried && !nameOk ? t('person.nameNeeded') : undefined}
            value={form.name}
            onChange={(event) => change({ name: event.currentTarget.value })}
          />
          {!short && (
            <>
              {codeBox}
              {phoneBox}
              {user.root &&
                setup &&
                (setup.departments.length > 0 || setup.positions.length > 0) && (
                  <FieldPair>
                    {setup.departments.length > 0 && departmentBox}
                    {setup.positions.length > 0 && (
                      <PickBox
                        label={t('addPerson.position')}
                        searchable
                        value={form.position}
                        onChange={(value) => change({ position: value as string })}
                        data={[
                          { value: '', label: t('staff.noPosition') },
                          ...setup.positions.map((unit) => ({ value: unit.id, label: unit.name })),
                        ]}
                      />
                    )}
                  </FieldPair>
                )}
            </>
          )}
          <Fold title={t('addPerson.more')} open={short && foldRefused} last={phone}>
            <Stack>
              {short && (
                <>
                  {codeBox}
                  {phoneBox}
                </>
              )}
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
              {sees && (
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
