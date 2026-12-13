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
import { Stack, Text } from '@mantine/core';
import {
  IconFingerprint,
  IconId,
  IconKey,
  IconLock,
  IconLockOpen,
  IconMail,
  IconPhone,
  IconQrcode,
  IconSend,
  IconTrash,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { BackLink } from '../../components/atoms/BackLink';
import { UnitWords } from '../../components/atoms/UnitWords';
import type { MenuAct } from '../../components/atoms/ActionMenu';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import { type EditAct, RecordActs } from '../../components/molecules/RecordActs';
import type { RecordCard } from '../../components/organisms/PageHeader';
import { FormMessage } from '../../components/molecules/FormMessage';
import { type RecordOutcome, SaveMessage } from '../../components/organisms/SaveMessage';
import { DangerZone, type DangerRow } from '../../components/organisms/DangerZone';
import { PageTabs } from '../../components/organisms/PageTabs';
import { RecordSections } from '../../components/organisms/SectionCard';
import { SaveBar } from '../../components/organisms/SaveBar';
import { PageState } from '../../components/organisms/PageState';
import { Loaded } from '../../frame/Loaded';
import { ICON_SIZES } from '../../design-system/tokens';
import { shownDay } from '../../day';
import { type PageProps, useLoad } from '../../page';
import { dropDoc, putDoc, useCopy } from '../../copies';
import { PasskeysDialog } from '../../parts/PasskeysDialog';
import { DeleteStaffDialog } from '../../parts/DeleteStaffDialog';
import { mergeExtra, ownStored, refusedFields } from '../../ownTexts';
import { PageShell } from '../../parts/PageShell';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { useRecordEdit } from '../../useRecordEdit';
import { PersonPermissions } from '../../parts/PersonPermissions';
import { HistoryView } from '../../parts/PersonHistory';
import { PersonProfile } from '../../parts/PersonProfile';
import { PersonSignIn } from '../../parts/PersonSignIn';
import { PersonActDialog } from '../../parts/PersonActDialog';
import { PhotoDialog } from '../../parts/PhotoDialog';
import { type Draft, draftOf, flatOf, sectionOf, staffDraftRefused } from '../../profileDraft';
import { isPersonAct, type PersonAct } from '../../staffActs';
import { keepsPersonal, personalToSend, refusedPersonal } from '../../personalTexts';
import { emailActKey } from '../../emailAct';
import { sameRights } from '../../rightsParent';
import {
  callHref,
  departmentOf,
  movedFields,
  personalPhoneOf,
  phoneOf,
  shortNameShown,
  spokenName,
  unitName,
  unitOf,
} from '../../staffNames';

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
  outcome: RecordOutcome;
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
  // The company's owner is nobody's to lock out or take over: the page draws none of the acts the server refuses on her.
  const isOwner = employee.owner === true;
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

  // The levels above the person's own rights, from the boxes as typed: the one value the permissions
  // tab draws and the save counts from, so the tab shows what the save will give.
  const below = layersOf(setup, {
    departmentId: draft.department,
    positionId: draft.position,
    own: {},
  });
  const stored = (layer: typeof own) => differences(layer, below);
  // In a company that holds the layer everybody has, a person with neither department nor position is read against it alone.
  const bare =
    setup.base !== undefined &&
    !setup.departments.some((unit) => unit.id === draft.department) &&
    !setup.positions.some((unit) => unit.id === draft.position);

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
  const permissionsChanged = !sameRights(own, drawn.employee.permissions);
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
                icon: <IconId size={ICON_SIZES.field} />,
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
    ...(user.root && !isOwner && passkeys !== null && passkeys > 0
      ? [
          {
            title: t('person.passkeysRemoveAll'),
            line: t('person.passkeysLine'),
            icon: <IconFingerprint size={ICON_SIZES.field} />,
            onAct: () => setDialog('passkeys'),
          },
        ]
      : []),
    ...(canSwitch && working && !isOwner
      ? [
          {
            title: t('person.switchOff'),
            line: t('person.lockLine'),
            icon: <IconLock size={ICON_SIZES.field} />,
            onAct: () => setDialog('switch'),
          },
        ]
      : []),
    ...(user.root && !isOwner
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
  // The acts of the head, one list: on a PC they are the head's buttons (`RecordActs`), on a phone the row under the card (`QuickActs`): the sign-in acts first, then the call (a locked person's unlock instead of them); none while the details are boxes. The edit, the page's main act, is its own (`edit`).
  const number = draftOf(doc, customFields).phone;
  const call = callHref(number);
  const quick: QuickAct[] = editing
    ? []
    : [
        ...(user.root && working && fields.qr && !isOwner
          ? [
              {
                key: 'invite',
                label: t('invite.act'),
                icon: <IconSend size={ICON_SIZES.button} />,
                onClick: () => setDialog('invite'),
                tight: true,
              },
            ]
          : []),
        ...(user.root && working && fields.qr && !isOwner
          ? [
              {
                key: 'qr',
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.button} />,
                onClick: () => setDialog('qr'),
                tight: true,
              },
            ]
          : []),
        ...(user.root && working && !isOwner
          ? [
              {
                key: 'password',
                label: t('person.openPassword'),
                icon: <IconKey size={ICON_SIZES.button} />,
                onClick: () => setDialog('password'),
                tight: true,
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
                only: 'phone' as const,
              },
            ]
          : []),
      ];
  const edit: EditAct | undefined = editable
    ? {
        editing,
        edit: t('person.edit'),
        stop: t('person.stopEdit'),
        onEdit: () => onEditing(true),
        onStop: () => onEditing(false),
      }
    : undefined;
  const acts =
    phone && quick.length > 0 ? <QuickActs label={t('person.acts')} acts={quick} /> : null;
  // A pull from the page's top checks the staff copy while the person is read, never over typed boxes.
  const pulling = usePullMark(actions.onRefresh, phone && !editing, t('common.copyRefresh'));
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
            panel: isOwner ? (
              <Text>{t('person.ownerPermissions')}</Text>
            ) : (
              <PersonPermissions
                own={own}
                below={below}
                fields={everyChange}
                busy={saving}
                onChange={setOwn}
                onUndo={() =>
                  // the bar names the profile's changes too, so its undo leaves them all
                  changed.length > 0 ? onEditing(false) : setOwn(drawn.employee.permissions)
                }
                onSave={savePermissions}
                editing={editing}
                againstBase={bare}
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
        />
      ),
    },
  ];
  const department = departmentOf(employee.department, setup.departments);
  const lead = fields.avatar ? (
    <PersonAvatar
      name={employee.name}
      letters={avatarLetters(employee.name)}
      photo={photo?.photo}
      slot={department?.slot ?? null}
      locked={employee.archived}
      place="page"
      onChange={editable && photo && (!phone || editing) ? () => setDialog('photo') : undefined}
    />
  ) : undefined;
  // On a PC the line is the short name, the code and the number, then the unit's words; on a phone the card draws it (the code in the code face).
  const unit = unitOf(employee, setup, employee.archived);
  const short = fields.shortName ? shortNameShown(employee) : '';
  const before = [isOwner ? t('staff.owner') : '', short, employee.code, phoneShown(number)]
    .filter(Boolean)
    .join(' · ');
  const line = <UnitWords before={before} {...unit} />;
  const backTo = `/staff${typeof listed === 'string' ? listed : ''}`;
  // On a phone the head is the card: the title row (the way back, the edit's pencil, or its cancel while editing) over the person's picture, name and line; the chip is drawn only for a locked person, the list's switch saying who is.
  const card: RecordCard = {
    code: employee.code,
    words: [isOwner ? t('staff.owner') : '', short].filter(Boolean).join(' · '),
    unit,
    parent: t('staff.title'),
    edit,
  };

  return (
    <PageShell
      title={employee.name}
      actions={
        <RecordActs acts={quick} edit={edit} menu={{ label: t('person.moreActs'), acts: more }} />
      }
      back={{ href: backTo, children: t('staff.back') }}
      card={card}
      recordStatus={employee.archived ? 'inactive' : 'active'}
      subtitle={line}
      lead={lead}
      status="ready"
    >
      {pulling}
      {acts}
      {employee.archived && !phone && (
        <FormMessage kind="info" standing>
          {t('person.archived')}
        </FormMessage>
      )}
      <SaveMessage
        outcome={outcome}
        words={{
          saved: t('person.saved'),
          failed: t('person.saveFailed'),
          forbidden: t('person.saveForbidden'),
          conflict: t('person.conflict'),
          reload: t('person.conflictReload'),
        }}
        onReload={actions.onReload}
      />
      {keysRemoved && (
        <FormMessage kind="saved">
          {t('person.passkeysRemoved', { name: spokenName(employee) })}
        </FormMessage>
      )}
      {codeChanged !== null && (
        <FormMessage kind="saved">{t('person.codeChanged', { code: codeChanged })}</FormMessage>
      )}
      <RecordSections
        editing={editing}
        keptOpen={phone && !editing ? keptOpen : []}
        nothing={t('person.nothingYet')}
      >
        <PageTabs
          tabs={tabs}
          value={tabs.some((one) => one.value === tab) ? tab : 'profile'}
          onChange={onTab}
        />
      </RecordSections>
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
        <PhotoDialog
          page={page}
          person={employee}
          held={photo}
          slot={department?.slot ?? null}
          onHeld={onPhoto}
          onClose={close}
        />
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
      doc.employee.owner !== true &&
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
  const record = useRecordEdit(page, doc, { editing: routed?.edit === true });
  const [gavePassword, setGavePassword] = useState(false);
  const [codeChanged, setCodeChanged] = useState<string | null>(null);
  // The photo as last saved or taken from a conflict, held here and not in the form: a save of the
  // details redraws the form, and its photo would go back to the one first read.
  const [photoNow, setPhotoNow] = useState<PhotoReply | null>(null);
  // The passkeys held once the root removed them: none, held here as the photo is.
  const [passkeysNow, setPasskeysNow] = useState<number | null>(null);
  const [tab, setTab] = useState('profile');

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
          key={record.formKey}
          page={page}
          doc={doc}
          // The render that first has the person draws from it; `drawn` holds it from the next.
          drawn={record.drawn ?? doc}
          setup={setup}
          outcome={record.outcome}
          saving={record.saving}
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
            record.redraw((was) => ownChange(was, next));
            record.clear();
            setCodeChanged(next.employee.code);
          }}
          onEmailChanged={(next) => {
            putDoc(client, 'staff', next);
            record.redraw((was) => ownChange(was, next));
            record.clear();
          }}
          onSave={(request, sections) =>
            void record.save(
              // `drawn` is set in the render that first has the person, before the form can be pressed.
              () => api.saveEmployee(id, { ...request, version: record.drawn!.version }),
              {
                put: (written) => putDoc(client, 'staff', written),
                sections,
                // The check brings their newer person, so each box they moved can say so.
                onConflict: () => void copy.check(),
              },
            )
          }
          keptOpen={record.keptOpen}
          onReload={() => {
            setPhotoNow(null);
            setPasskeysNow(null);
            setCodeChanged(null);
            photoRead.reload();
            passkeysRead.reload();
            // The check brings their newer person; the form starts afresh from it.
            void record.reload(() => copy.check());
          }}
          editing={record.editing}
          // The boxes are drawn afresh from the person as they stand, or the typing is dropped.
          onEditing={record.edit}
          tab={tab}
          onTab={(next) => {
            setTab(next);
            // coming back to the profile draws its sections as the person left them, closed
            record.closeKept();
          }}
          onSwitched={(next) => {
            putDoc(client, 'staff', next);
            record.restart({ editing: false });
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
