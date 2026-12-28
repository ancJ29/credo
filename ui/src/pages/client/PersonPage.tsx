import {
  avatarLetters,
  CODE_TAKEN,
  type CopyMoved,
  differences,
  type Employee,
  type EmployeeDoc,
  type Language,
  layersOf,
  type PhotoReply,
  type SavedEmployee,
  type SaveEmployeeRequest,
  type StaffSetup,
  staffConfig,
  notNamed,
  phoneShown,
  type SignInMethodsReply,
  nameSchema,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../../components/atoms/ActionMenu';
import { BackLink } from '../../components/atoms/BackLink';
import { HeadParts, UnitWords } from '../../components/atoms/UnitWords';
import { PersonAvatar } from '../../components/atoms/PersonAvatar';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import type { FieldAct } from '../../components/molecules/DetailField';
import { type EditAct, RecordActs } from '../../components/molecules/RecordActs';
import { PageHeader, type RecordCard } from '../../components/organisms/PageHeader';
import { PersonFacts } from '../../parts/PersonFacts';
import { RecordHead } from '../../parts/RecordHead';
import { FormMessage } from '../../components/molecules/FormMessage';
import { type RecordOutcome, SaveMessage } from '../../components/organisms/SaveMessage';
import { DangerZone } from '../../components/organisms/DangerZone';
import { PageTabs } from '../../components/organisms/PageTabs';
import { RecordSections } from '../../components/organisms/SectionCard';
import { SaveBar } from '../../components/organisms/SaveBar';
import { PageState } from '../../components/organisms/PageState';
import { Loaded } from '../../frame/Loaded';
import { ICON_SIZES, TABLET_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { shownDay } from '../../day';
import { type PageProps, useLoad } from '../../page';
import { dropDoc, putDoc, putPerson, useSought } from '../../copies';
import { PERSONAL_BOXES, personSeen, seesPersonal, useStaff } from '../../sees';
import { PasskeysDialog } from '../../parts/PasskeysDialog';
import { DeleteStaffDialog } from '../../parts/DeleteStaffDialog';
import { refusedFields } from '../../ownTexts';
import { PageShell } from '../../parts/PageShell';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { type Before, useBefore } from '../../useBefore';
import { useRecordEdit } from '../../useRecordEdit';
import { withoutRights } from '../../parts/PermissionEditor';
import { PersonPermissions } from '../../parts/PersonPermissions';
import { PersonSteps } from '../../parts/PersonSteps';
import { HistoryView } from '../../parts/PersonHistory';
import { PersonProfile } from '../../parts/PersonProfile';
import { PersonSignIn } from '../../parts/PersonSignIn';
import { personRequest } from './personRequest';
import { codeHolder, usePersonCode } from './usePersonCode';
import { PersonActDialog } from '../../parts/PersonActDialog';
import { PhotoDialog } from '../../parts/PhotoDialog';
import { type Draft, draftOf, flatOf, sectionOf, staffDraftRefused } from '../../profileDraft';
import { type ActKey, actsOf, isPersonAct, type PersonAct, personActs } from '../../staffActs';
import { refusedPersonal } from '../../personalTexts';
import { sameWhateverTheKeyOrder } from '../../rightsParent';
import {
  codeOrNotNamed,
  departmentOf,
  movedFields,
  shortNameShown,
  unitName,
  unitOf,
} from '../../staffNames';

/** The dangerous acts in the zone's order, each with the line under its title; the delete has none, its window says it. */
const DANGER_LINE = {
  passkeys: 'person.passkeysLine',
  switch: 'person.lockLine',
  delete: undefined,
} as const;

/** The words each key of a draft is named by in the bar: the person's own, then the personal items'. */
const KEY_WORD: Record<string, string> = {
  name: 'person.name',
  code: 'person.code',
  shortName: 'person.shortName',
  phone: 'person.phone',
  personalPhone: 'person.personalPhone',
  note: 'person.note',
  department: 'person.department',
  position: 'person.position',
  ...Object.fromEntries(
    Object.entries(PERSONAL_BOXES).map(([key, { word }]) => [`personal.${key}`, word]),
  ),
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
  /** The operator has the sign-in by code switched off. */
  codeOff: boolean;
  onPasskeysRemoved: () => void;
  /** The save just made was refused as a code another person holds. */
  taken: boolean;
  /** A colleague's name and code by their id, from the staff copy, or null where it lacks them. */
  nameOf: (id: string) => Pick<Employee, 'name' | 'code'> | null;
  /** The name of whoever else holds a code, from the staff copy, or null where it lacks them. */
  holderOf: (code: string) => string | null;
  /** Whether the person's details are open in boxes, and the way to open or close them. */
  editing: boolean;
  onEditing: (editing: boolean) => void;
  tab: string;
  onTab: (tab: string) => void;
  onEmailChanged: (doc: SavedEmployee) => void;
  /** `sections` are the folded sections the save changed, which stay open after it on a phone. */
  onSave: (request: Omit<SaveEmployeeRequest, 'version'>, sections: string[]) => void;
  /** The folded sections the last save changed, drawn open. */
  keptOpen: readonly string[];
  onReload: () => void;
  /** A person switched off or back on: the doc the service answered with. */
  onSwitched: (doc: SavedEmployee) => void;
  /** The root deleted the person, and how that moved the list: the page leaves for it. */
  onDeleted: (copy: CopyMoved | null) => void;
  /** A write met a newer record, which its refusal carried: the copy takes it, so the next press goes over it. */
  onConflict: (theirs: EmployeeDoc) => void;
  onPasswordGiven: () => void;
  /** What an add pressed again said when it opened this page: said until the person is saved here. */
  before: Before | null;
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
  codeOff,
  onPasskeysRemoved,
  taken,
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
  const { fields, customFields } = staffConfig(setup);
  const editable = actsOf(user, employee, fields).edit;
  const editing = wantsEditing && editable;
  // The personal card is drawn for whoever may see it, while the company keeps any item.
  const sees = seesPersonal(user, fields);
  const first = draftOf(drawn, customFields, i18n.language);
  const [draft, setDraft] = useState<Draft>(first);
  const [tried, setTried] = useState(false);
  const [own, setOwn] = useState(drawn.employee.permissions);
  // The dialog a header act opened over the page, if one is.
  const [dialog, setDialog] = useState<PersonAct | 'photo' | 'delete' | 'passkeys' | null>(null);
  // The passkeys the root just removed: said on the page, where the danger zone's act was.
  const [keysRemoved, setKeysRemoved] = useState(false);

  // A value refused after a try is said at its field until it fits.
  const refusedOwn = tried ? refusedFields(i18n.language, customFields, draft.own, first.own) : [];
  const refusedDates = tried && sees ? refusedPersonal(fields, draft.personal, first.personal) : [];
  const moved = movedFields(flatOf(first), flatOf(draft));
  // The code is a box beside the name; a refusal of it is said there, and the box takes the focus.
  const { codeBox, changed, newCode } = usePersonCode({
    drawn,
    current: employee,
    tried,
    taken,
    holderOf,
    moved,
    onTab,
  });
  const names = (keys: string[]) =>
    keys.map((key) =>
      key.startsWith('own.')
        ? (customFields.find((field) => field.key === key.slice(4))?.label[
            i18n.language as Language
          ] ?? key.slice(4))
        : t(KEY_WORD[key] as 'person.name'),
    );

  // What a newer save of the person holds, for each box it moved since the form was drawn.
  const newest = flatOf(draftOf(doc, customFields, i18n.language));
  const newer = Object.fromEntries([
    ...newCode,
    ...movedFields(flatOf(first), newest).map((key) => {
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
      return [key, shown || '—'] as [string, string];
    }),
  ]);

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

  const permissionsChanged = !sameWhateverTheKeyOrder(own, drawn.employee.permissions);
  // The one save of the person, from either tab: it sends what was changed in both, the profile's
  // boxes and the permissions, or one save would drop the other's. False when a box is refused.
  const send = () => {
    setTried(true);
    if (
      !codeBox.valid ||
      !nameSchema.safeParse(draft.name).success ||
      staffDraftRefused({ fields, customFields }, draft, sees, first, i18n.language)
    ) {
      return false;
    }
    codeBox.send();
    // The form starts from the stored bag: a key it does not show survives, and an emptied field
    // removes its own.
    const sections = [...new Set(moved.map(sectionOf).filter((section) => section !== null))];
    actions.onSave(
      personRequest({
        draft,
        first,
        drawn,
        fields,
        customFields,
        sees,
        root: user.root,
        language: i18n.language,
        code: codeBox.normal,
        // the rights go only where the rights, the department or the position moved: left out,
        // the server keeps the stored layer, with any right this page does not know
        permissions:
          permissionsChanged ||
          draft.department !== first.department ||
          draft.position !== first.position
            ? stored(own)
            : undefined,
      }),
      sections,
    );
    return true;
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    send();
  };
  const phone = usePhone();
  // A box of the profile the save refuses is said at its box, so the person is taken there.
  const savePermissions = () => {
    // read from 768 there is no profile tab to be taken to
    if (!send() && (phone || editing)) onTab('profile');
  };
  // The bars of both tabs name the same changes, since either one saves them all.
  const everyChange = [...names(changed), ...(permissionsChanged ? [t('person.permissions')] : [])];

  const tablet = useMatches(null, TABLET_QUERY);
  // The acts a place of the page picks, in its order, each shown to whom the server lets do it, as the person stands.
  const acts = <Key extends ActKey>(...keys: Key[]) => personActs(user, employee, fields, keys);
  /** The email's change as an act beside its value. */
  const fieldAct = (key: 'email'): FieldAct | undefined =>
    acts(key).map(({ label }) => ({ words: t(label), onPress: () => setDialog(key) }))[0];
  // The dangerous acts are the zone's alone, on the profile tab, and not while the details are boxes:
  // every passkey where the person holds one, the lock of a person working, the delete, locked person or not.
  const dangerRows = acts(
    ...(passkeys ? (['passkeys'] as const) : []),
    ...(working ? (['switch'] as const) : []),
    'delete',
  ).map(({ key, label, icon: Icon }) => ({
    title: t(label),
    line: DANGER_LINE[key] && t(DANGER_LINE[key]),
    icon: <Icon size={ICON_SIZES.field} />,
    onAct: () => setDialog(key),
  }));
  // The acts of the person's sign-in (a locked person's unlock instead of them; the call is the number's own, beside it in the contact row): a phone's are the row under the card (`QuickActs`), from 768 the head's buttons (`RecordActs`). The edit, the page's main act, is its own (`edit`).
  const signing: QuickAct[] = acts(
    'invite',
    'qr',
    'password',
    ...(working ? [] : (['switch'] as const)),
  ).map(({ key, label, short, icon: Icon }) => ({
    key,
    label: t(label),
    short: short && t(short),
    icon: <Icon size={ICON_SIZES.button} />,
    onClick: () => setDialog(key),
    tight: key !== 'switch',
  }));
  // Beyond the head's buttons: the add of an email where none is held, and at a tablet, whose head is narrower, the invitation. A lone one is its own button, two are the "⋯" menu. A phone has no menu: its acts are the row's, and the email's add is in the sign-in tab. An email held is changed by its pencil in that tab alone, at every width.
  const beyond = phone
    ? []
    : acts(
        ...(tablet ? (['invite'] as const) : []),
        ...(employee.email ? [] : (['email'] as const)),
      );
  const more =
    beyond.length > 1
      ? beyond.map(({ key, label, icon: Icon }) => ({
          label: t(label),
          icon: <Icon size={ICON_SIZES.field} />,
          onClick: () => setDialog(key),
        }))
      : [];
  const lone: QuickAct[] =
    beyond.length === 1
      ? beyond.map(({ key, label, icon: Icon }) => ({
          key,
          label: t(label),
          icon: <Icon size={ICON_SIZES.button} />,
          onClick: () => setDialog(key),
        }))
      : [];
  const head = [...signing.filter(({ key }) => !(tablet && key === 'invite')), ...lone];
  // From 768, while read, the page is drawn as an order's: a head with one row of acts, one card, the tabs under it.
  const reading = !phone && !editing;
  // One dangerous act stands red at the row's end; of several, all stand last in "⋯".
  const [takeAway, ...others] = dangerRows;
  const menuActs: MenuAct[] = [
    ...more,
    ...(others.length > 0
      ? dangerRows.map(({ title, icon, onAct }) => ({
          label: title,
          icon,
          onClick: onAct,
          danger: true,
        }))
      : []),
  ];
  // The rights are chosen in their own tab; from any other, "Sửa" opens the profile's boxes.
  const startEdit = () => {
    if (!phone && !(tab === 'permissions' && user.root && working && !isOwner)) onTab('profile');
    onEditing(true);
  };
  const edit: EditAct | undefined = editable
    ? {
        editing,
        edit: t('person.edit'),
        stop: t('person.stopEdit'),
        onEdit: startEdit,
        onStop: () => onEditing(false),
      }
    : undefined;
  const actsRow =
    phone && !editing && signing.length > 0 ? (
      <QuickActs label={t('person.acts')} acts={signing} />
    ) : null;
  // A pull from the page's top checks the staff copy while the person is read, never over typed boxes.
  const pulling = usePullMark(actions.onRefresh, phone && !editing, t('common.copyRefresh'));
  const close = () => setDialog(null);

  // The browser's own bubble never shows: the page says a refusal itself, at its box, and on a phone opens the fold.
  const profile = (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        <PersonProfile
          employee={editing ? drawn.employee : employee}
          setup={setup}
          seesPersonal={sees}
          editing={editing}
          root={user.root}
          draft={editing ? draft : draftOf(doc, customFields, i18n.language)}
          onChange={(next) => setDraft((was) => ({ ...was, ...next }))}
          tried={tried}
          refusedOwn={refusedOwn}
          refusedPersonal={refusedDates}
          newer={editing ? newer : {}}
          today={page.today()}
          codeBox={codeBox}
          danger={
            !editing && dangerRows.length > 0 ? (
              <DangerZone rows={dangerRows} collapsible />
            ) : undefined
          }
        />
        {editing && everyChange.length > 0 && (
          <SaveBar
            fields={everyChange}
            // the rights are one entry however many were changed: no number then
            count={!permissionsChanged}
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
          doc={doc}
          setup={setup}
          ready={ready}
          passkeys={passkeys}
          codeOff={codeOff}
          emailAct={fieldAct('email')}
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
              <>
                <PersonSteps page={page} person={employee} setup={setup} />
                <PersonPermissions
                  own={own}
                  below={below}
                  fields={everyChange}
                  count={!permissionsChanged}
                  busy={saving}
                  onChange={setOwn}
                  onUndo={() =>
                    // the bar names the profile's changes too, so its undo leaves them all
                    changed.length > 0 ? onEditing(false) : setOwn(drawn.employee.permissions)
                  }
                  onSave={savePermissions}
                  editing={editing}
                  againstBase={bare}
                  without={withoutRights(page)}
                />
              </>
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
      nameless={notNamed(employee)}
      place="page"
      onChange={editable && photo && (!phone || editing) ? () => setDialog('photo') : undefined}
    />
  ) : undefined;
  // On a PC the line is the short name and the code, then the unit's words (the number is the contact card's); on a phone the card draws it (the code in the code face).
  const unit = unitOf(employee, setup, employee.archived);
  const short = fields.shortName ? shortNameShown(employee) : '';
  const code = codeOrNotNamed(employee, t('staffNames.notNamed'));
  const before = [isOwner ? t('staff.owner') : '', short, code].filter(Boolean);
  const line = <UnitWords before={<HeadParts parts={before} code={code} />} {...unit} />;
  const backTo = `/staff${typeof listed === 'string' ? listed : ''}`;
  // On a phone the head is the card: the title row (the way back, the edit's pencil, or its cancel while editing) over the person's picture, name and line; the chip is drawn only for a locked person, the list's switch saying who is.
  const card: RecordCard = {
    code,
    words: [isOwner ? t('staff.owner') : '', short].filter(Boolean).join(' · '),
    unit,
    parent: t('staff.title'),
    edit,
  };

  // What the page says of the last write, and of an add pressed again.
  const said = (
    <>
      <SaveMessage
        outcome={taken ? null : outcome}
        words={{
          saved: t('person.saved'),
          failed: t('person.saveFailed'),
          forbidden: t('person.saveForbidden'),
          conflict: t('person.conflict'),
          reload: t('person.conflictReload'),
        }}
        onReload={actions.onReload}
      />
      {(actions.before === 'saved' || actions.before === 'both') && (
        <FormMessage kind="warning">{t('parts.savedBefore')}</FormMessage>
      )}
      {(actions.before === 'password' || actions.before === 'both') && (
        <FormMessage
          kind="warning"
          act={
            acts('password').length > 0 ? (
              <ActionButton meaning="other" onClick={() => setDialog('password')}>
                {t('person.openPassword')}
              </ActionButton>
            ) : undefined
          }
        >
          {t('person.savedBefore')}
        </FormMessage>
      )}
      {keysRemoved && <FormMessage kind="saved">{t('person.passkeysRemoved')}</FormMessage>}
    </>
  );
  const asked = (
    <>
      {isPersonAct(dialog) && (
        <PersonActDialog
          act={dialog}
          doc={doc}
          page={page}
          onClose={close}
          onChanged={(act, next) =>
            act === 'email' ? actions.onEmailChanged(next) : actions.onSwitched(next)
          }
          onConflict={actions.onConflict}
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
          onConflict={actions.onConflict}
        />
      )}
    </>
  );
  const shownTabs = reading ? tabs.filter(({ value }) => value !== 'profile') : tabs;
  const sections = (
    <RecordSections
      editing={editing}
      foldEditing={phone}
      keptOpen={phone && !editing ? keptOpen : []}
      nothing={t('person.nothingYet')}
    >
      <PageTabs
        tabs={shownTabs}
        value={shownTabs.some((one) => one.value === tab) ? tab : shownTabs[0].value}
        onChange={onTab}
      />
    </RecordSections>
  );
  if (reading)
    return (
      <Stack gap="md">
        <RecordHead
          back={{ href: backTo, children: t('staff.title') }}
          title={
            <PageHeader
              title={employee.name}
              status={employee.archived ? 'inactive' : undefined}
              subtitle={line}
              lead={lead}
            />
          }
        >
          {edit && (
            <div data-act="press">
              <ActionButton
                meaning="main"
                tall
                icon={<IconPencil size={ICON_SIZES.button} />}
                onClick={edit.onEdit}
              >
                {edit.edit}
              </ActionButton>
            </div>
          )}
          {head.map(({ key, label, icon, onClick }) => (
            <div key={key} data-act="press">
              <ActionButton meaning="plain" icon={icon} onClick={onClick}>
                {label}
              </ActionButton>
            </div>
          ))}
          {menuActs.length > 0 && (
            <div data-act="menu">
              <ActionMenu label={t('person.moreActs')} acts={menuActs} />
            </div>
          )}
          {takeAway && others.length === 0 && (
            <div data-act="take">
              <ActionButton
                meaning="other"
                actColour="danger"
                icon={takeAway.icon}
                onClick={takeAway.onAct}
              >
                {takeAway.title}
              </ActionButton>
            </div>
          )}
        </RecordHead>
        {said}
        <PersonFacts
          employee={employee}
          setup={setup}
          held={draftOf(doc, customFields, i18n.language)}
          seesPersonal={sees}
          today={page.today()}
        />
        {sections}
        {asked}
      </Stack>
    );
  return (
    <PageShell
      title={employee.name}
      actions={
        <RecordActs
          acts={head}
          edit={edit}
          menu={{ label: t('person.moreActs'), acts: more }}
          keepPlace={editing}
        />
      }
      back={{ href: backTo, children: t('staff.title') }}
      card={card}
      recordStatus={employee.archived ? 'inactive' : undefined}
      subtitle={line}
      lead={lead}
      status="ready"
    >
      {pulling}
      {actsRow}
      {said}
      {sections}
      {asked}
    </PageShell>
  );
}

/** The person as the form was drawn, taking what a change of their own (an email) made: the
 * field it changed and how they sign in. Its version too, but only while the reply differs from what
 * the form drew in nothing else; where someone else saved meanwhile, the drawn version stays, so the
 * next save meets its conflict and shows what is newer. */
const ownChange = (was: EmployeeDoc, next: EmployeeDoc): EmployeeDoc => {
  const employee = { ...was.employee, email: next.employee.email };
  const alone = sameWhateverTheKeyOrder({ ...next.employee, email: 0 }, { ...employee, email: 0 });
  return { ...was, version: alone ? next.version : was.version, employee, signIn: next.signIn };
};

/** One person: their details, how they sign in and, for whoever may, changes. The person and the
 * setup come from the staff copy, drawn at once; the photo and the passkeys are one read each, run
 * together. A save sends the version it was read at; a conflict, a failure or a refusal keeps what
 * was typed. */
export function PersonPage({
  methods = null,
  ...page
}: PageProps & { methods?: SignInMethodsReply | null }) {
  const { api } = page;
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const routed = useLocation().state as { edit?: unknown; list?: unknown } | null;
  const client = useQueryClient();
  const navigate = useNavigate();
  const copy = useStaff(page);
  const doc = copy.data?.people.find((one) => one.employee.id === id) ?? null;
  const setup = copy.data?.setup ?? null;
  const wants = {
    photo: doc !== null && setup !== null && staffConfig(setup).fields.avatar,
    // Only who may remove a person's passkeys reads them.
    passkeys:
      doc !== null &&
      setup !== null &&
      actsOf(page.user, doc.employee, staffConfig(setup).fields).passkeys,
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
  const sought = useSought(copy, doc !== null);
  const record = useRecordEdit(page, doc, { editing: routed?.edit === true });
  const { before, drop } = useBefore();
  const [gavePassword, setGavePassword] = useState(false);
  // The photo as last saved or taken from a conflict, held here and not in the form: a save of the
  // details redraws the form, and its photo would go back to the one first read.
  const [photoNow, setPhotoNow] = useState<PhotoReply | null>(null);
  // The passkeys held once the root removed them: none, held here as the photo is.
  const [passkeysNow, setPasskeysNow] = useState<number | null>(null);
  const [tab, setTab] = useState('profile');

  const taken = (theirs: EmployeeDoc) => putDoc(client, 'staff', theirs);
  const reads = [sought, photoRead.status, passkeysRead.status];
  const status = reads.includes('failed')
    ? 'failed'
    : reads.includes('loading')
      ? 'loading'
      : 'ready';

  // Still missing after a check made since the page opened: deleted, or no such address.
  if (doc === null && sought === 'ready') {
    const back = {
      href: `/staff${typeof routed?.list === 'string' ? routed.list : ''}`,
      children: t('staff.title'),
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
          codeOff={methods?.code === false}
          onPasskeysRemoved={() => setPasskeysNow(0)}
          taken={record.detail === CODE_TAKEN}
          // The form is drawn only where the copy holds the person, so the copy is there.
          nameOf={(other) =>
            copy.data!.people.find((one) => one.employee.id === other)?.employee ?? null
          }
          holderOf={(code) => codeHolder(copy.data!.people, id, code)}
          onEmailChanged={(next) => {
            putPerson(client, next);
            record.redraw((was) => ownChange(was, personSeen(next, page.user, setup)));
            record.clear();
          }}
          onSave={(request, sections) =>
            void record.save<{ kind: 'saved'; doc: SavedEmployee }>(
              // `drawn` is set in the render that first has the person, before the form can be pressed.
              () => api.saveEmployee(id, { ...request, version: record.drawn!.version }),
              {
                put: (_, { doc: written }) => {
                  putPerson(client, written);
                  drop();
                },
                sections,
                // The refusal carried their newer person, so each box they moved can say so.
                onConflict: taken,
              },
            )
          }
          keptOpen={record.keptOpen}
          onReload={() => {
            setPhotoNow(null);
            setPasskeysNow(null);
            photoRead.reload();
            passkeysRead.reload();
            // The copy holds their newer person already; the form starts afresh from it.
            record.reload();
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
            putPerson(client, next);
            record.restart({ editing: false });
          }}
          onDeleted={(moved) => {
            // The list as it was left, and the line that says who went; the copy then drops them, so
            // the page never draws itself without them.
            void navigate(`/staff${typeof routed?.list === 'string' ? routed.list : ''}`, {
              state: { deleted: doc.employee.name },
            });
            dropDoc(client, 'staff', id, moved);
          }}
          onConflict={taken}
          onPasswordGiven={() => {
            setGavePassword(true);
            drop();
          }}
          before={before}
          onRefresh={() => copy.check()}
        />
      )}
    </Loaded>
  );
}
