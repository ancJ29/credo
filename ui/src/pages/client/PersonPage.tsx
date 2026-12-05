import {
  avatarLetters,
  can,
  differences,
  type EmployeeDoc,
  type Language,
  layersOf,
  type PhotoReply,
  type SaveEmployeeRequest,
  type StaffSetup,
  staffConfig,
  phoneKept,
  phoneShown,
} from '@credo/shared';
import { Box, Group, Stack, Text } from '@mantine/core';
import {
  IconFingerprint,
  IconKey,
  IconLock,
  IconLockOpen,
  IconMail,
  IconPencil,
  IconPhone,
  IconQrcode,
  IconTrash,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, type SubmitEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { BackLink } from '../../components/atoms/BackLink';
import { valueLine } from '../../components/atoms/ValueBadge';
import { ActionMenu, type MenuAct } from '../../components/atoms/ActionMenu';
import { IconAction } from '../../components/atoms/IconAction';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { PullMark } from '../../components/atoms/PullMark';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import { TitleRow } from '../../components/molecules/TitleRow';
import { PageHeader } from '../../components/organisms/PageHeader';
import { FormMessage } from '../../components/molecules/FormMessage';
import { DangerZone, type DangerRow } from '../../components/organisms/DangerZone';
import { PageTabs } from '../../components/organisms/PageTabs';
import { SaveBar } from '../../components/organisms/SaveBar';
import { PageState } from '../../components/organisms/PageState';
import { Loaded } from '../../frame/Loaded';
import { ICON_SIZES, TOKENS } from '../../design-system/tokens';
import { shownDay } from '../../day';
import { type PageProps, refusal, useLoad } from '../../page';
import { dropDoc, putDoc, useCopy } from '../../copies';
import { PasskeysDialog } from '../../parts/PasskeysDialog';
import { DeleteStaffDialog } from '../../parts/DeleteStaffDialog';
import { mergeExtra, ownStored, refusedFields } from '../../parts/ownFields';
import { PageShell } from '../../parts/PageShell';
import { usePhone } from '../../usePhone';
import { usePull } from '../../usePull';
import { PersonPermissions, sourcesOf } from '../../parts/PersonPermissions';
import { HistoryView } from '../../parts/PersonHistory';
import { PersonProfile } from '../../parts/PersonProfile';
import { PersonSignIn } from '../../parts/PersonSignIn';
import { PersonActDialog } from '../../parts/PersonActDialog';
import { PhotoDialog } from '../../parts/PhotoDialog';
import { type Draft, draftOf, flatOf, sectionOf, staffDraftRefused } from '../../profileDraft';
import { isPersonAct, type PersonAct } from '../../staffActs';
import { keepsPersonal, personalToSend, refusedPersonal } from '../../parts/personalFields';
import { emailActKey } from '../../emailAct';
import {
  callHref,
  movedFields,
  personalPhoneOf,
  phoneOf,
  shortNameShown,
  spokenName,
  unitName,
} from '../../staffNames';

type SaveOutcome = 'saved' | 'failed' | 'forbidden' | 'conflict' | null;

/** The words each key of a draft is named by in the bar: the person's own, then the personal items'. */
const KEY_WORD: Record<string, string> = {
  name: 'person.name',
  shortName: 'person.shortName',
  phone: 'person.phone',
  personalPhone: 'person.personalPhone',
  note: 'person.note',
  department: 'person.department',
  position: 'person.position',
  'personal.idCard': 'fields.idCard',
  'personal.licenceNumber': 'fields.licenceNumber',
  'personal.licenceClass': 'fields.licenceClass',
  'personal.licenceExpires': 'fields.licenceExpires',
  'personal.birthDate': 'fields.birthDate',
  'personal.startDate': 'fields.startDate',
  'personal.address': 'fields.address',
};

type FormProps = {
  page: PageProps;
  /** The person as the staff copy holds them now. */
  doc: EmployeeDoc;
  /** The person as the form was drawn from: a save goes over its version, and what moved since is said. */
  drawn: EmployeeDoc;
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
  /** Whether the person's details are open in boxes, and the way to open or close them. */
  editing: boolean;
  onEditing: (editing: boolean) => void;
  tab: string;
  onTab: (tab: string) => void;
  onCodeChanged: (doc: EmployeeDoc) => void;
  onEmailChanged: (doc: EmployeeDoc) => void;
  /** `sections` are the folded sections the save changed, which stay open after it on a phone. */
  onSave: (request: Omit<SaveEmployeeRequest, 'version'>, sections: string[]) => void;
  /** The folded sections the last save changed, drawn open. */
  keptOpen: readonly string[];
  onReload: () => void;
  /** A person switched off or back on: the doc the service answered with. */
  onSwitched: (doc: EmployeeDoc) => void;
  /** The root deleted the person: the page leaves for the list. */
  onDeleted: () => void;
  /** A dialog met a newer record: the staff copy is checked, so the next press goes over it. */
  onDialogConflict: () => void;
  onPasswordGiven: () => void;
  /** A pull from the page's top: the staff copy is checked; the promise ends with the check. */
  onRefresh: () => Promise<unknown>;
};

/** A head act of the page: a framed button with its words from the PC's width, and below it (a tablet's head is narrower) the same act as a framed icon named by them. Both are drawn and the stylesheet hides one, so the first paint is already the right one. */
function HeaderAct({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <>
      <ActionButton meaning="other" icon={icon} onClick={onClick} visibleFrom="lg">
        {label}
      </ActionButton>
      <Box hiddenFrom="lg">
        <IconAction framed label={label} icon={icon} onClick={onClick} />
      </Box>
    </>
  );
}

function PersonForm({
  page,
  doc,
  drawn,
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
  editing: wantsEditing,
  onEditing,
  tab,
  onTab,
  keptOpen,
  ...actions
}: FormProps) {
  const { t, i18n } = useTranslation();
  const { user } = page;
  const { employee } = doc;
  // The list as it was left, narrowed and searched, when the person was opened from it.
  const listed = (useLocation().state as { list?: unknown } | null)?.list;
  const working = !employee.archived;
  const editable = can(user, 'staff.canEdit') && working;
  const editing = wantsEditing && editable;
  const { fields, customFields } = staffConfig(setup);
  // The personal card is drawn for whoever may see it, while the company keeps any item.
  const seesPersonal = can(user, 'staff.canSeePersonal') && keepsPersonal(fields);
  const first = draftOf(drawn, customFields);
  const [draft, setDraft] = useState<Draft>(first);
  const [tried, setTried] = useState(false);
  const [own, setOwn] = useState(drawn.employee.permissions);
  // The dialog a header act opened over the page, if one is.
  const [dialog, setDialog] = useState<PersonAct | 'photo' | 'delete' | 'passkeys' | null>(null);
  // The passkeys the root just removed: said on the page, where the danger zone's act was.
  const [keysRemoved, setKeysRemoved] = useState(false);

  // A value refused after a try is said at its field until it fits.
  const refusedOwn = tried ? refusedFields(customFields, draft.own, first.own) : [];
  const refusedDates =
    tried && seesPersonal ? refusedPersonal(fields, draft.personal, first.personal) : [];
  const changed = movedFields(flatOf(first), flatOf(draft));
  const names = (keys: string[]) =>
    keys.map((key) =>
      key.startsWith('own.')
        ? (customFields.find((field) => field.key === key.slice(4))?.label[
            i18n.language as Language
          ] ?? key.slice(4))
        : t(KEY_WORD[key] as 'person.name'),
    );

  // What a newer save of the person holds, for each box it moved since the form was drawn.
  const newest = flatOf(draftOf(doc, customFields));
  const newer = Object.fromEntries(
    movedFields(flatOf(first), newest).map((key) => {
      const text = newest[key];
      const shown =
        key === 'department'
          ? unitName(employee.department, setup.departments)
          : key === 'position'
            ? unitName(employee.position, setup.positions)
            : key === 'phone' || key === 'personalPhone'
              ? phoneShown(text)
              : /^(personal\.(birthDate|startDate|licenceExpires))$/.test(key) && text !== ''
                ? shownDay(text, i18n.language as Language)
                : text;
      return [key, shown || '—'];
    }),
  );

  const stored = (layer: typeof own) =>
    differences(
      layer,
      layersOf(setup, { departmentId: draft.department, positionId: draft.position, own: {} }),
    );

  // The one save of the person, from either tab: it sends what was changed in both, the profile's
  // boxes and the permissions, or one save would drop the other's. False when a box is refused.
  const send = () => {
    setTried(true);
    if (staffDraftRefused({ fields, customFields }, draft, seesPersonal, first)) return false;
    // The form starts from the stored bag: a key it does not show survives, and an emptied field
    // removes its own.
    const sections = [...new Set(changed.map(sectionOf).filter((section) => section !== null))];
    actions.onSave(
      {
        name: draft.name,
        extra: mergeExtra(drawn.employee.extra, {
          phone: phoneKept(draft.phone, phoneOf(drawn.employee)).trim() || undefined,
          // a second phone the form drew and the person emptied is sent null, which empties it; one
          // it never drew is left out, so the stored one stays
          ...(fields.personalPhone
            ? {
                personalPhone:
                  phoneKept(draft.personalPhone, personalPhoneOf(drawn.employee)).trim() ||
                  (first.personalPhone ? null : undefined),
              }
            : {}),
          note: draft.note.trim() || undefined,
          ...ownStored(customFields, draft.own, { was: first.own, extra: drawn.employee.extra }),
        }),
        // an emptied short name is sent empty; personal items only from who sees them
        ...(fields.shortName ? { shortName: draft.shortName.trim() || null } : {}),
        ...(seesPersonal
          ? { personal: personalToSend(fields, draft.personal, first.personal) }
          : {}),
        ...(user.root
          ? {
              departmentId: draft.department || null,
              positionId: draft.position || null,
              permissions: stored(own),
            }
          : {}),
      },
      sections,
    );
    return true;
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    send();
  };
  // A box of the profile the save refuses is said at its box, so the person is taken there.
  const savePermissions = () => {
    if (!send()) onTab('profile');
  };
  const permissionsChanged = JSON.stringify(own) !== JSON.stringify(drawn.employee.permissions);
  // The bars of both tabs name the same changes, since either one saves them all.
  const everyChange = [...names(changed), ...(permissionsChanged ? [t('person.permissions')] : [])];

  // Each act of the header is shown to whom the server lets do it, as the person stands.
  const canSwitch = can(user, 'staff.canDelete');
  const phone = usePhone();
  // A phone has no menu: its acts are the grid's, and the code's change is in the sign-in tab.
  const more: MenuAct[] = phone
    ? []
    : [
        ...(user.root && working && !editing
          ? [
              {
                label: t('person.openCode'),
                icon: <IconKey size={ICON_SIZES.field} />,
                onClick: () => setDialog('code'),
              },
            ]
          : []),
        ...(user.root && working && !editing && fields.email
          ? [
              {
                label: t(emailActKey(drawn.employee.email)),
                icon: <IconMail size={ICON_SIZES.field} />,
                onClick: () => setDialog('email'),
              },
            ]
          : []),
      ];
  // The dangerous acts are the zone's alone, on the profile tab, and not while the details are boxes:
  // the lock for whoever may, the delete for the root, locked person or not.
  const dangerRows: DangerRow[] = [
    ...(user.root && passkeys !== null && passkeys > 0
      ? [
          {
            title: t('person.passkeysRemoveAll'),
            line: t('person.passkeysLine'),
            icon: <IconFingerprint size={ICON_SIZES.field} />,
            onAct: () => setDialog('passkeys'),
          },
        ]
      : []),
    ...(canSwitch && working
      ? [
          {
            title: t('person.switchOff'),
            line: t('person.lockLine'),
            icon: <IconLock size={ICON_SIZES.field} />,
            onAct: () => setDialog('switch'),
          },
        ]
      : []),
    ...(user.root
      ? [
          {
            title: t('person.delete'),
            line: t('person.deleteLine'),
            icon: <IconTrash size={ICON_SIZES.field} />,
            onAct: () => setDialog('delete'),
          },
        ]
      : []),
  ];
  const header = (
    <Group gap="xs" wrap="nowrap">
      {user.root && working && fields.qr && !editing && (
        <HeaderAct
          icon={<IconQrcode size={ICON_SIZES.button} />}
          label={t('person.openQr')}
          onClick={() => setDialog('qr')}
        />
      )}
      {user.root && working && !editing && (
        <HeaderAct
          icon={<IconKey size={ICON_SIZES.button} />}
          label={t('person.openPassword')}
          onClick={() => setDialog('password')}
        />
      )}
      {canSwitch && !working && (
        <ActionButton
          meaning="other"
          icon={<IconLockOpen size={ICON_SIZES.button} />}
          onClick={() => setDialog('switch')}
        >
          {t('person.switchOn')}
        </ActionButton>
      )}
      {editable && (
        <ActionButton
          meaning={editing ? 'quiet' : 'main'}
          icon={editing ? undefined : <IconPencil size={ICON_SIZES.button} />}
          onClick={() => onEditing(!editing)}
        >
          {t(editing ? 'person.stopEdit' : 'person.edit')}
        </ActionButton>
      )}
      {more.length > 0 && <ActionMenu label={t('person.moreActs')} acts={more} />}
    </Group>
  );
  // On a phone the acts are one row under the header, an icon over its words: the sign-in acts first, then
  // the call (a locked person's unlock instead of them); the page's main act, the edit, is the title row's
  // pencil, and none of them is drawn while the details are boxes.
  const number = draftOf(doc, customFields).phone;
  const call = callHref(number);
  const phoneActs: QuickAct[] = editing
    ? []
    : [
        ...(user.root && working && fields.qr
          ? [
              {
                key: 'qr',
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.button} />,
                onClick: () => setDialog('qr'),
              },
            ]
          : []),
        ...(user.root && working
          ? [
              {
                key: 'password',
                label: t('person.openPassword'),
                icon: <IconKey size={ICON_SIZES.button} />,
                onClick: () => setDialog('password'),
              },
            ]
          : []),
        ...(canSwitch && !working
          ? [
              {
                key: 'unlock',
                label: t('person.switchOn'),
                icon: <IconLockOpen size={ICON_SIZES.button} />,
                onClick: () => setDialog('switch'),
              },
            ]
          : []),
        ...(call
          ? [
              {
                key: 'call',
                label: t('staff.call'),
                icon: <IconPhone size={ICON_SIZES.button} />,
                href: call,
              },
            ]
          : []),
      ];
  const acts =
    phone && phoneActs.length > 0 ? <QuickActs label={t('person.acts')} acts={phoneActs} /> : null;
  // A pull from the page's top checks the staff copy while the person is read, never over typed boxes.
  const [pulled, setPulled] = useState(false);
  const pulling = usePull(() => {
    setPulled(true);
    void actions.onRefresh().finally(() => setPulled(false));
  }, phone && !editing);
  const close = () => setDialog(null);

  const profile = (
    <form onSubmit={submit}>
      <Stack gap="lg">
        <PersonProfile
          employee={editing ? drawn.employee : employee}
          setup={setup}
          seesPersonal={seesPersonal}
          editing={editing}
          root={user.root}
          draft={editing ? draft : draftOf(doc, customFields)}
          onChange={(next) => setDraft((was) => ({ ...was, ...next }))}
          tried={tried}
          refusedOwn={refusedOwn}
          refusedPersonal={refusedDates}
          newer={editing ? newer : {}}
          today={page.today()}
          onOpenCode={() => setDialog('code')}
          withoutBasic={phone && !editing}
          keptOpen={phone && !editing ? keptOpen : []}
          danger={
            !editing && dangerRows.length > 0 ? (
              <DangerZone rows={dangerRows} collapsible />
            ) : undefined
          }
        />
        {editing && everyChange.length > 0 && (
          <SaveBar
            fields={everyChange}
            problem={null}
            busy={saving}
            onUndo={() => onEditing(false)}
          />
        )}
      </Stack>
    </form>
  );

  const tabs = [
    { value: 'profile', label: t('person.tab.profile'), panel: profile },
    {
      value: 'signIn',
      label: t('person.tab.signIn'),
      panel: (
        <PersonSignIn
          page={page}
          doc={doc}
          setup={setup}
          ready={ready}
          passkeys={passkeys}
          editing={editing}
          onOpenEmail={() => setDialog('email')}
          onOpenCode={
            phone && user.root && working && !editing ? () => setDialog('code') : undefined
          }
        />
      ),
    },
    ...(user.root && working
      ? [
          {
            value: 'permissions',
            label: t('person.tab.permissions'),
            panel: (
              <PersonPermissions
                own={own}
                below={layersOf(setup, {
                  departmentId: drawn.employee.department?.id,
                  positionId: drawn.employee.position?.id,
                  own: {},
                })}
                from={sourcesOf(setup, drawn.employee)}
                fields={everyChange}
                busy={saving}
                onChange={setOwn}
                onUndo={() =>
                  // the bar names the profile's changes too, so its undo leaves them all
                  changed.length > 0 ? onEditing(false) : setOwn(drawn.employee.permissions)
                }
                onSave={savePermissions}
                editing={editing}
              />
            ),
          },
        ]
      : []),
    {
      value: 'history',
      label: t('person.tab.history'),
      panel: (
        <HistoryView
          key={doc.version}
          page={page}
          id={employee.id}
          version={doc.version}
          nameOf={nameOf}
          editing={editing}
        />
      ),
    },
  ];
  const lead = fields.avatar ? (
    <PersonAvatar
      name={employee.name}
      letters={avatarLetters(employee.name)}
      photo={photo?.photo}
      place="page"
      onChange={editable && photo && (!phone || editing) ? () => setDialog('photo') : undefined}
    />
  ) : undefined;
  // On a phone the code is the badge's number: monospace, grey, after the short name.
  const words = [fields.shortName ? shortNameShown(employee) : '', phone ? '' : phoneShown(number)];
  const plain = phone
    ? words[0]
    : [words[0], employee.code, words[1]].filter((part) => part).join(' · ');
  const line = valueLine(
    phone ? (
      <>
        {plain && `${plain} · `}
        <Text span inherit c="dimmed" style={TOKENS.codeFace}>
          {employee.code}
        </Text>
      </>
    ) : (
      plain
    ),
    [
      unitName(employee.department, setup.departments),
      unitName(employee.position, setup.positions),
    ],
    phone,
  );

  const backTo = `/staff${typeof listed === 'string' ? listed : ''}`;
  // On a phone the head is one title row (the way back, the edit's pencil, or its cancel while editing) over the
  // person's header; the chip is drawn only for a locked person, the list's switch saying who is.
  const phoneHead = (
    <>
      <TitleRow
        back={{ to: backTo, label: t('staff.back'), words: t('staff.title') }}
        acts={
          editable ? (
            editing ? (
              <ActionButton meaning="quiet" onClick={() => onEditing(false)}>
                {t('person.stopEdit')}
              </ActionButton>
            ) : (
              <IconAction
                accent
                label={t('person.edit')}
                icon={<IconPencil size={ICON_SIZES.bar} />}
                onClick={() => onEditing(true)}
              />
            )
          ) : undefined
        }
      />
      <PageHeader
        title={employee.name}
        status={employee.archived ? 'inactive' : undefined}
        subtitle={line}
        lead={lead}
      />
    </>
  );

  return (
    <PageShell
      title={employee.name}
      actions={phone ? undefined : header}
      back={{ href: backTo, children: t('staff.back') }}
      head={phone ? phoneHead : undefined}
      recordStatus={employee.archived ? 'inactive' : 'active'}
      subtitle={line}
      lead={lead}
      status="ready"
    >
      <PullMark offset={pulling} checking={pulled} label={t('common.copyRefresh')} />
      {acts}
      {employee.archived && !phone && (
        <FormMessage kind="info" standing>
          {t('person.archived')}
        </FormMessage>
      )}
      {outcome === 'saved' && <FormMessage kind="saved">{t('person.saved')}</FormMessage>}
      {keysRemoved && (
        <FormMessage kind="saved">
          {t('person.passkeysRemoved', { name: spokenName(employee) })}
        </FormMessage>
      )}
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
      <PageTabs
        tabs={tabs}
        value={tabs.some((one) => one.value === tab) ? tab : 'profile'}
        onChange={onTab}
      />
      {isPersonAct(dialog) && (
        <PersonActDialog
          act={dialog}
          doc={doc}
          page={page}
          holderOf={holderOf}
          onClose={close}
          onChanged={(act, next) =>
            act === 'code'
              ? actions.onCodeChanged(next)
              : act === 'email'
                ? actions.onEmailChanged(next)
                : actions.onSwitched(next)
          }
          onConflict={actions.onDialogConflict}
          onGiven={actions.onPasswordGiven}
        />
      )}
      {dialog === 'photo' && photo && (
        <PhotoDialog page={page} person={employee} held={photo} onHeld={onPhoto} onClose={close} />
      )}
      {dialog === 'passkeys' && (
        <PasskeysDialog
          page={page}
          person={employee}
          onClose={close}
          onRemoved={() => {
            setKeysRemoved(true);
            onPasskeysRemoved();
          }}
        />
      )}
      {dialog === 'delete' && (
        <DeleteStaffDialog
          page={page}
          person={employee}
          version={doc.version}
          onClose={close}
          onDeleted={actions.onDeleted}
          onConflict={actions.onDialogConflict}
        />
      )}
    </PageShell>
  );
}

/** A value's text with its keys in order, so two persons read alike whatever order their keys came in. */
const settled = (value: unknown): string =>
  JSON.stringify(value, (_, held: unknown) =>
    held && typeof held === 'object' && !Array.isArray(held)
      ? Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1)))
      : held,
  );

/** The person as the form was drawn, taking what a change of their own (a code, an email) made: the
 * field it changed and how they sign in. Its version too, but only while the reply differs from what
 * the form drew in nothing else; where someone else saved meanwhile, the drawn version stays, so the
 * next save meets its conflict and shows what is newer. */
const ownChange = (was: EmployeeDoc, next: EmployeeDoc): EmployeeDoc => {
  const employee = { ...was.employee, code: next.employee.code, email: next.employee.email };
  const alone =
    settled({ ...next.employee, code: 0, email: 0 }) ===
    settled({ ...employee, code: 0, email: 0 });
  return { ...was, version: alone ? next.version : was.version, employee, signIn: next.signIn };
};

/** One person: their details, how they sign in and, for whoever may, changes. The person and the
 * setup come from the staff copy, drawn at once; the photo and the passkeys are one read each, run
 * together. A save sends the version it was read at; a conflict, a failure or a refusal keeps what
 * was typed. */
export function PersonPage(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const routed = useLocation().state as { edit?: unknown; list?: unknown } | null;
  const client = useQueryClient();
  const navigate = useNavigate();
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
  // It keeps the whole person, so a save that lost can say what moved under it.
  const [drawn, setDrawn] = useState<{ key: number; doc: EmployeeDoc } | null>(null);
  if (doc && (drawn === null || drawn.key !== formKey)) setDrawn({ key: formKey, doc });
  // The details are boxes while editing, open from the first draw when the router says so.
  const [editing, setEditing] = useState(() => routed?.edit === true);
  const [tab, setTab] = useState('profile');
  // The folded sections the last save changed: they are drawn open after it, so the person sees what they changed.
  const [keptOpen, setKeptOpen] = useState<string[]>([]);

  // A person still missing after a check made since the page opened is not there: deleted, or no such address.
  const notThere = missing && checkedSince && !copy.checking && copy.status !== 'failed';
  const status =
    copy.status === 'failed' || photoRead.status === 'failed' || passkeysRead.status === 'failed'
      ? 'failed'
      : missing
        ? 'loading'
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
      if (result.kind === 'conflict') {
        // The check brings their newer person, so each box they moved can say so.
        setOutcome('conflict');
        void copy.check();
      } else onDone(result as T);
    } catch (error) {
      onFailed(refusal(error, page));
    }
  }

  /** What a write answered with the person's doc: the copy takes it, and the form starts afresh.
   * `kept` are the sections the write changed, drawn open from this one fresh start only. */
  const took = (written: EmployeeDoc, kept: string[] = []) => {
    putDoc(client, 'staff', written);
    setKeptOpen(kept);
    setFormKey((n) => n + 1);
  };

  async function save(
    request: Omit<SaveEmployeeRequest, 'version'>,
    version: string,
    sections: string[],
  ) {
    setSaving(true);
    setOutcome(null);
    await act(
      () => api.saveEmployee(id, { ...request, version }),
      (result) => {
        took(result.doc, sections);
        setEditing(false);
        setOutcome('saved');
      },
      (kind) => setOutcome(kind === 'forbidden' ? 'forbidden' : 'failed'),
    );
    setSaving(false);
  }

  if (notThere) {
    const back = {
      href: `/staff${typeof routed?.list === 'string' ? routed.list : ''}`,
      children: t('staff.back'),
    };
    return (
      <Stack gap="lg">
        <BackLink {...back} />
        <PageState state="notFound">{t('person.notThere')}</PageState>
      </Stack>
    );
  }

  return (
    <Loaded status={status} onRetry={copy.reload}>
      {doc && setup && (
        <PersonForm
          key={formKey}
          page={page}
          doc={doc}
          // The render that first has the person draws from it; `drawn` holds it from the next.
          drawn={(drawn ?? { doc }).doc}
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
            setDrawn((was) => was && { ...was, doc: ownChange(was.doc, next) });
            setOutcome(null);
            setCodeChanged(next.employee.code);
          }}
          onEmailChanged={(next) => {
            putDoc(client, 'staff', next);
            setDrawn((was) => was && { ...was, doc: ownChange(was.doc, next) });
            setOutcome(null);
          }}
          onSave={(request, sections) => void save(request, drawn!.doc.version, sections)}
          keptOpen={keptOpen}
          onReload={() => {
            setPhotoNow(null);
            setPasskeysNow(null);
            setOutcome(null);
            setCodeChanged(null);
            setKeptOpen([]);
            photoRead.reload();
            passkeysRead.reload();
            // The check brings their newer person; the form starts afresh from it.
            void copy.check().then(() => setFormKey((n) => n + 1));
          }}
          editing={editing}
          onEditing={(next) => {
            setEditing(next);
            setOutcome(null);
            setKeptOpen([]);
            // The boxes are drawn afresh from the person as they stand, or the typing is dropped.
            setFormKey((n) => n + 1);
          }}
          tab={tab}
          onTab={(next) => {
            setTab(next);
            // coming back to the profile draws its sections as the person left them, closed
            setKeptOpen([]);
          }}
          onSwitched={(next) => {
            took(next);
            setEditing(false);
          }}
          onDeleted={() => {
            // The list as it was left, and the line that says who went; the copy then drops them, so
            // the page never draws itself without them.
            void navigate(`/staff${typeof routed?.list === 'string' ? routed.list : ''}`, {
              state: { deleted: doc.employee.name },
            });
            dropDoc(client, 'staff', id);
          }}
          onDialogConflict={() => void copy.check()}
          onPasswordGiven={() => setGavePassword(true)}
          onRefresh={() => copy.check()}
        />
      )}
    </Loaded>
  );
}
