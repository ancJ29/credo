import {
  can,
  differences,
  layersOf,
  type EmployeeDoc,
  type PermissionLayer,
  type PhotoReply,
  type SaveEmployeeRequest,
  SHORT_NAME_MAX,
  type StaffSetup,
  staffConfig,
} from '@credo/shared';
import { Group, NativeSelect, Stack, Text, Textarea, TextInput } from '@mantine/core';
import {
  IconKey,
  IconLock,
  IconNote,
  IconPhone,
  IconPower,
  IconQrcode,
  IconShieldCheck,
  IconUser,
  IconUserCheck,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import { DetailCard, DetailColumns, FieldPair } from '../../parts/DetailCards';
import { Loaded } from '../../frame/Loaded';
import {
  mergeExtra,
  OwnFieldInput,
  type OwnTexts,
  ownStored,
  ownTextsOf,
  refusedFields,
} from '../../parts/ownFields';
import { type PageProps, refusal, useLoad } from '../../page';
import { putDoc, useCopy } from '../../copies';
import { PermissionEditor } from '../../parts/PermissionEditor';
import { PersonHistory } from '../../parts/PersonHistory';
import { PhotoPanel } from '../../parts/PhotoPanel';
import { EmailPanel, PasskeysPanel } from '../../parts/SignInPanels';
import { CodeDialog } from '../../parts/CodeDialog';
import { PasswordDialog } from '../../parts/PasswordDialog';
import { QrDialog } from '../../parts/QrDialog';
import { SwitchOffDialog } from '../../parts/SwitchOffDialog';
import {
  keepsPersonal,
  PersonalCard,
  type PersonalTexts,
  personalTextsOf,
  personalToSend,
  refusedPersonal,
} from '../../parts/personalFields';
import { noteOf, personalPhoneOf, phoneOf, unitName } from '../../staffNames';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../../components/atoms/ActionMenu';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageShell } from '../../parts/PageShell';

const READ_ONLY = { input: { fontFamily: 'ui-monospace, monospace' } };
type SaveOutcome = 'saved' | 'failed' | 'forbidden' | 'conflict' | null;

type FormProps = {
  page: PageProps;
  doc: EmployeeDoc;
  setup: StaffSetup;
  outcome: SaveOutcome;
  saving: boolean;
  ready: boolean;
  photo: PhotoReply | null;
  onPhoto: (photo: PhotoReply) => void;
  /** How many passkeys the person holds, read for the root where passkeys are on; null unread. */
  passkeys: number | null;
  onPasskeysRemoved: () => void;
  /** The code the person was just given, or null. */
  codeChanged: string | null;
  /** A colleague's name by their id, from the staff copy, or null where it lacks them. */
  nameOf: (id: string) => string | null;
  /** The name of whoever holds a code, from the staff copy, or null where it lacks them. */
  holderOf: (code: string) => string | null;
  onCodeChanged: (doc: EmployeeDoc) => void;
  onEmailChanged: (doc: EmployeeDoc) => void;
  onConflict: () => void;
  onSave: (request: Omit<SaveEmployeeRequest, 'version'>) => void;
  onReload: () => void;
  /** A person switched off or back on: the doc the service answered with. */
  onSwitched: (doc: EmployeeDoc) => void;
  /** A dialog met a newer record: the staff copy is checked, so the next press goes over it. */
  onDialogConflict: () => void;
  onPasswordGiven: () => void;
};

function PersonForm({
  page,
  doc,
  setup,
  outcome,
  saving,
  ready,
  photo,
  onPhoto,
  passkeys,
  onPasskeysRemoved,
  codeChanged,
  nameOf,
  holderOf,
  ...actions
}: FormProps) {
  const { t } = useTranslation();
  const { user } = page;
  const { employee } = doc;
  // The list as it was left, narrowed and searched, when the person was opened from it.
  const listed = (useLocation().state as { list?: unknown } | null)?.list;
  const editable = can(user, 'staff.canEdit') && !employee.archived;
  const [name, setName] = useState(employee.name);
  const { fields, customFields } = staffConfig(setup);
  const [phone, setPhone] = useState(phoneOf(employee));
  const [personalPhone, setPersonalPhone] = useState(personalPhoneOf(employee));
  const [note, setNote] = useState(noteOf(employee));
  const stored = ownTextsOf(customFields, employee.extra);
  const [values, setValues] = useState<OwnTexts>(stored);
  const [shortName, setShortName] = useState(employee.shortName ?? '');
  // The personal card is drawn for whoever may see it, while the company keeps any item.
  const seesPersonal = can(user, 'staff.canSeePersonal') && keepsPersonal(fields);
  const storedPersonal = personalTextsOf(employee);
  const [personal, setPersonal] = useState<PersonalTexts>(storedPersonal);
  const [tried, setTried] = useState(false);
  // A value refused after a try is said at its field until it fits.
  const refused = tried ? refusedFields(customFields, values, stored) : [];
  const refusedDates =
    tried && seesPersonal ? refusedPersonal(fields, personal, storedPersonal) : [];
  const [department, setDepartment] = useState(employee.department?.id ?? '');
  const [position, setPosition] = useState(employee.position?.id ?? '');
  const [own, setOwn] = useState<PermissionLayer>(employee.permissions);
  // The dialog a header act opened over the page, if one is.
  const [dialog, setDialog] = useState<'password' | 'qr' | 'code' | 'switch' | null>(null);
  // What a permission left alone would give: the layers as chosen on the form, with no layer of
  // their own (an empty one adds nothing).
  const below = layersOf(setup, { departmentId: department, positionId: position, own: {} });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (
      refusedFields(customFields, values, stored).length > 0 ||
      (seesPersonal && refusedPersonal(fields, personal, storedPersonal).length > 0)
    ) {
      return;
    }
    // The form starts from the stored bag: a key it does not show survives, and an emptied field
    // removes its own.
    actions.onSave({
      name,
      extra: mergeExtra(employee.extra, {
        phone: phone.trim() || undefined,
        ...(fields.personalPhone ? { personalPhone: personalPhone.trim() || undefined } : {}),
        note: note.trim() || undefined,
        ...ownStored(customFields, values, { was: stored, extra: employee.extra }),
      }),
      // an emptied short name is sent empty; personal items only from who sees them
      ...(fields.shortName ? { shortName: shortName.trim() || null } : {}),
      ...(seesPersonal ? { personal: personalToSend(fields, personal) } : {}),
      ...(user.root
        ? {
            departmentId: department || null,
            positionId: position || null,
            permissions: differences(own, below),
          }
        : {}),
    });
  };

  const unitSelect = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    units: StaffSetup['departments'],
  ) => (
    <NativeSelect
      label={label}
      value={value}
      disabled={employee.archived}
      onChange={(event) => onChange(event.currentTarget.value)}
      data={[
        { value: '', label: t('person.noneChosen') },
        ...units.map((unit) => ({ value: unit.id, label: unit.name })),
      ]}
    />
  );

  // Each act of the header is shown to whom the server lets do it, as the person stands.
  const working = !employee.archived;
  const canSwitch = can(user, 'staff.canDelete');
  const more: MenuAct[] = [
    ...(user.root && working
      ? [
          {
            label: t('person.openCode'),
            icon: <IconKey size={ICON_SIZES.field} />,
            onClick: () => setDialog('code'),
          },
        ]
      : []),
    ...(canSwitch && working
      ? [
          {
            label: t('person.switchOff'),
            icon: <IconPower size={ICON_SIZES.field} />,
            onClick: () => setDialog('switch'),
            danger: true,
          },
        ]
      : []),
  ];
  const header = (
    <Group gap="xs">
      {user.root && working && fields.qr && (
        <ActionButton
          meaning="other"
          icon={<IconQrcode size={ICON_SIZES.button} />}
          onClick={() => setDialog('qr')}
        >
          {t('person.openQr')}
        </ActionButton>
      )}
      {user.root && working && (
        <ActionButton
          meaning="other"
          icon={<IconLock size={ICON_SIZES.button} />}
          onClick={() => setDialog('password')}
        >
          {t('person.openPassword')}
        </ActionButton>
      )}
      {canSwitch && !working && (
        <ActionButton
          meaning="other"
          icon={<IconUserCheck size={ICON_SIZES.button} />}
          onClick={() => setDialog('switch')}
        >
          {t('person.switchOn')}
        </ActionButton>
      )}
      {more.length > 0 && <ActionMenu label={t('person.moreActs')} acts={more} />}
    </Group>
  );
  const close = () => setDialog(null);

  return (
    <PageShell
      title={employee.name}
      actions={header}
      back={{
        href: `/staff${typeof listed === 'string' ? listed : ''}`,
        children: t('staff.back'),
      }}
      recordStatus={employee.archived ? 'inactive' : 'active'}
      subtitle={employee.code}
      status="ready"
    >
      {employee.archived && (
        <FormMessage kind="info" standing>
          {t('person.archived')}
        </FormMessage>
      )}
      {outcome === 'saved' && <FormMessage kind="saved">{t('person.saved')}</FormMessage>}
      {codeChanged !== null && (
        <FormMessage kind="saved">{t('person.codeChanged', { code: codeChanged })}</FormMessage>
      )}
      {(outcome === 'failed' || outcome === 'forbidden') && (
        <FormMessage kind="error">
          {t(outcome === 'failed' ? 'person.saveFailed' : 'person.saveForbidden')}
        </FormMessage>
      )}
      {outcome === 'conflict' && (
        <FormMessage
          kind="warning"
          act={
            <ActionButton meaning="other" onClick={actions.onReload}>
              {t('person.conflictReload')}
            </ActionButton>
          }
        >
          {t('person.conflict')}
        </FormMessage>
      )}
      <DetailColumns
        main={
          <form onSubmit={submit}>
            <Stack gap="lg">
              <DetailCard icon={<IconUser size={14} />} title={t('person.basic')}>
                <FieldPair>
                  <TextInput
                    label={t('person.name')}
                    required
                    readOnly={!editable}
                    value={name}
                    onChange={(event) => setName(event.currentTarget.value)}
                  />
                  {fields.shortName && (
                    <TextInput
                      label={t('person.shortName')}
                      maxLength={SHORT_NAME_MAX}
                      readOnly={!editable}
                      value={shortName}
                      onChange={(event) => setShortName(event.currentTarget.value)}
                    />
                  )}
                  <TextInput
                    label={t('person.signInName')}
                    readOnly
                    value={employee.code}
                    styles={READ_ONLY}
                  />
                  {user.root ? (
                    <>
                      {unitSelect(
                        t('person.department'),
                        department,
                        setDepartment,
                        setup.departments,
                      )}
                      {unitSelect(t('person.position'), position, setPosition, setup.positions)}
                    </>
                  ) : (
                    <>
                      <TextInput
                        label={t('person.department')}
                        readOnly
                        value={unitName(employee.department, setup.departments) ?? ''}
                      />
                      <TextInput
                        label={t('person.position')}
                        readOnly
                        value={unitName(employee.position, setup.positions) ?? ''}
                      />
                    </>
                  )}
                </FieldPair>
                <Text>
                  {!ready
                    ? t('person.signInNotYet')
                    : employee.email && fields.email
                      ? t('person.signInReadyEmail', { code: employee.code, email: employee.email })
                      : t('person.signInReady', { code: employee.code })}
                </Text>
              </DetailCard>
              {seesPersonal && (
                <PersonalCard
                  fields={fields}
                  texts={personal}
                  refused={refusedDates}
                  readOnly={!editable}
                  onChange={(next) => setPersonal((was) => ({ ...was, ...next }))}
                />
              )}
              <DetailCard icon={<IconPhone size={14} />} title={t('person.contacts')}>
                <FieldPair>
                  <TextInput
                    label={t('person.phone')}
                    type="tel"
                    readOnly={!editable}
                    value={phone}
                    onChange={(event) => setPhone(event.currentTarget.value)}
                  />
                  {fields.personalPhone && (
                    <TextInput
                      label={t('person.personalPhone')}
                      type="tel"
                      readOnly={!editable}
                      value={personalPhone}
                      onChange={(event) => setPersonalPhone(event.currentTarget.value)}
                    />
                  )}
                </FieldPair>
              </DetailCard>
              <DetailCard icon={<IconNote size={14} />} title={t('person.note')}>
                <Textarea
                  label={t('person.note')}
                  readOnly={!editable}
                  value={note}
                  onChange={(event) => setNote(event.currentTarget.value)}
                />
                {customFields.map((field) => (
                  <OwnFieldInput
                    key={field.key}
                    field={field}
                    value={values[field.key]}
                    refused={refused.includes(field.key)}
                    readOnly={!editable}
                    onChange={(value) => setValues((was) => ({ ...was, [field.key]: value }))}
                  />
                ))}
              </DetailCard>
              {user.root && !employee.archived && (
                <DetailCard icon={<IconShieldCheck size={14} />} title={t('person.permissions')}>
                  <Text {...TYPE.caption}>{t('person.permissionsIntro')}</Text>
                  <PermissionEditor
                    mode="each"
                    label={t('person.permissions')}
                    layer={own}
                    below={below}
                    onChange={setOwn}
                  />
                </DetailCard>
              )}
              {editable && (
                <ActionButton meaning="main" submit busy={saving}>
                  {t('person.save')}
                </ActionButton>
              )}
            </Stack>
          </form>
        }
        side={
          <Stack gap="lg">
            {photo && (
              <PhotoPanel
                page={page}
                id={employee.id}
                name={employee.name}
                shortName={employee.shortName}
                held={photo}
                onHeld={onPhoto}
                editable={editable}
              />
            )}
            {user.root && !employee.archived && fields.email && (
              <EmailPanel
                page={page}
                id={employee.id}
                version={doc.version}
                email={employee.email ?? null}
                onChanged={actions.onEmailChanged}
                onConflict={actions.onConflict}
              />
            )}
            {passkeys !== null && (
              <PasskeysPanel
                page={page}
                id={employee.id}
                name={employee.name}
                held={passkeys}
                onRemoved={onPasskeysRemoved}
              />
            )}
            <PersonHistory page={page} id={employee.id} version={doc.version} nameOf={nameOf} />
          </Stack>
        }
      />
      {dialog === 'password' && (
        <PasswordDialog
          page={page}
          person={employee}
          onClose={close}
          onGiven={actions.onPasswordGiven}
        />
      )}
      {dialog === 'qr' && <QrDialog page={page} person={employee} onClose={close} />}
      {dialog === 'code' && (
        <CodeDialog
          page={page}
          person={employee}
          version={doc.version}
          holderOf={holderOf}
          onClose={close}
          onChanged={actions.onCodeChanged}
          onConflict={actions.onDialogConflict}
        />
      )}
      {dialog === 'switch' && (
        <SwitchOffDialog
          page={page}
          person={employee}
          version={doc.version}
          back={employee.archived}
          onClose={close}
          onDone={actions.onSwitched}
          onConflict={actions.onDialogConflict}
        />
      )}
    </PageShell>
  );
}

/** One person: their details, how they sign in and, for whoever may, changes. The person and the
 * setup come from the staff copy, drawn at once; the photo and the passkeys are one read each, run
 * together. A save sends the version it was read at; a conflict, a failure or a refusal keeps what
 * was typed. */
export function PersonPage(page: PageProps) {
  const { api } = page;
  const { id = '' } = useParams();
  const client = useQueryClient();
  const copy = useCopy('staff', page);
  const [opened] = useState(() => Date.now());
  const doc = copy.data?.people.find((one) => one.employee.id === id) ?? null;
  const setup = copy.data?.setup ?? null;
  const wants = {
    photo: doc !== null && setup !== null && staffConfig(setup).fields.avatar,
    // Only the root reads a person's passkeys, where the company keeps them and the person stays.
    passkeys:
      doc !== null &&
      setup !== null &&
      page.user.root &&
      !doc.employee.archived &&
      staffConfig(setup).fields.passkey,
  };
  const photoRead = useLoad(
    ['employee-photo', id, wants.photo],
    async () => (wants.photo ? await api.getPhoto(id) : null),
    page,
  );
  const passkeysRead = useLoad(
    ['employee-passkeys', id, wants.passkeys],
    async () => (wants.passkeys ? await api.personPasskeys(id) : null),
    page,
  );
  // A person the copy lacks may have been added since it was checked: it is checked once more,
  // and a person still missing after a check made since this page opened is not there.
  const missing = copy.data !== null && doc === null;
  const checkedSince = copy.checkedAt !== null && copy.checkedAt >= opened;
  const asked = useRef(false);
  useEffect(() => {
    if (missing && !checkedSince && !copy.checking && !asked.current) {
      asked.current = true;
      copy.refresh();
    }
  }, [missing, checkedSince, copy]);
  const [outcome, setOutcome] = useState<SaveOutcome>(null);
  const [saving, setSaving] = useState(false);
  const [gavePassword, setGavePassword] = useState(false);
  const [codeChanged, setCodeChanged] = useState<string | null>(null);
  // The photo as last saved or taken from a conflict, held here and not in the form: a save of the
  // details redraws the form, and its photo would go back to the one first read.
  const [photoNow, setPhotoNow] = useState<PhotoReply | null>(null);
  // The passkeys held once the root removed them: none, held here as the photo is.
  const [passkeysNow, setPasskeysNow] = useState<number | null>(null);
  // The form starts afresh from the stored person when this changes: after a save or an archive,
  // not after a new code, so what was typed in the details survives it.
  const [formKey, setFormKey] = useState(0);
  // The version the form was drawn from: a save goes out over it, not the copy's newest, so a newer
  // person that lands under an open form meets a conflict instead of being overwritten.
  const [drawn, setDrawn] = useState<{ key: number; version: string } | null>(null);
  if (doc && (drawn === null || drawn.key !== formKey))
    setDrawn({ key: formKey, version: doc.version });

  const status =
    copy.status === 'failed' || photoRead.status === 'failed' || passkeysRead.status === 'failed'
      ? 'failed'
      : missing
        ? checkedSince && !copy.checking
          ? 'failed'
          : 'loading'
        : doc === null || photoRead.status === 'loading' || passkeysRead.status === 'loading'
          ? 'loading'
          : 'ready';

  async function act<T extends { kind: string }>(
    run: () => Promise<T | { kind: 'conflict' }>,
    onDone: (result: T) => void,
    onFailed: (kind: ReturnType<typeof refusal>) => void,
  ) {
    try {
      const result = await run();
      if (result.kind === 'conflict') setOutcome('conflict');
      else onDone(result as T);
    } catch (error) {
      onFailed(refusal(error, page));
    }
  }

  /** What a write answered with the person's doc: the copy takes it, and the form starts afresh. */
  const took = (written: EmployeeDoc) => {
    putDoc(client, 'staff', written);
    setFormKey((n) => n + 1);
  };

  async function save(request: Omit<SaveEmployeeRequest, 'version'>, version: string) {
    setSaving(true);
    setOutcome(null);
    await act(
      () => api.saveEmployee(id, { ...request, version }),
      (result) => {
        took(result.doc);
        setOutcome('saved');
      },
      (kind) => setOutcome(kind === 'forbidden' ? 'forbidden' : 'failed'),
    );
    setSaving(false);
  }

  return (
    <Loaded status={status} onRetry={copy.reload}>
      {doc && setup && (
        <PersonForm
          key={formKey}
          page={page}
          doc={doc}
          setup={setup}
          outcome={outcome}
          saving={saving}
          ready={doc.signIn.ready || gavePassword}
          photo={photoNow ?? photoRead.data}
          onPhoto={setPhotoNow}
          passkeys={passkeysNow ?? passkeysRead.data}
          onPasskeysRemoved={() => setPasskeysNow(0)}
          codeChanged={codeChanged}
          // The form is drawn only where the copy holds the person, so the copy is there.
          nameOf={(other) =>
            copy.data!.people.find((one) => one.employee.id === other)?.employee.name ?? null
          }
          holderOf={(code) =>
            copy.data!.people.find((one) => one.employee.code === code)?.employee.name ?? null
          }
          onCodeChanged={(next) => {
            putDoc(client, 'staff', next);
            // The change is this person's own: what is typed stays, over the version it made.
            setDrawn((was) => was && { ...was, version: next.version });
            setOutcome(null);
            setCodeChanged(next.employee.code);
          }}
          onEmailChanged={(next) => {
            putDoc(client, 'staff', next);
            setDrawn((was) => was && { ...was, version: next.version });
            setOutcome(null);
          }}
          onConflict={() => setOutcome('conflict')}
          // `drawn` is set in the render that first has the person, before the form can be pressed.
          onSave={(request) => void save(request, drawn!.version)}
          onReload={() => {
            setPhotoNow(null);
            setPasskeysNow(null);
            setOutcome(null);
            setCodeChanged(null);
            photoRead.reload();
            passkeysRead.reload();
            // The check brings their newer person; the form starts afresh from it.
            void copy.check().then(() => setFormKey((n) => n + 1));
          }}
          onSwitched={took}
          onDialogConflict={() => void copy.check()}
          onPasswordGiven={() => setGavePassword(true)}
        />
      )}
    </Loaded>
  );
}
