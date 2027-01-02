import {
  limitsPresses,
  commonLayer,
  type EmployeeDoc,
  namesHeldTwice,
  nextCode,
  type PermissionId,
  type PermissionLayer,
  type SaveStaffSetupRequest,
  type StaffSetup,
  STAFF_FIELD_KINDS,
  staffConfig,
  type StaffUnit,
  UNIT_HELD,
} from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { type ComponentProps, type ReactNode, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DeleteButton } from './DeleteButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { OpenableRow } from '../components/molecules/OpenableRow';
import { TYPE, WIDTHS } from '../design-system/tokens';
import { PageHeader } from '../components/organisms/PageHeader';
import { RowList } from '../components/organisms/RowList';
import { CopyFailed } from './CopyAge';
import { useStaff } from '../sees';
import { useCopy } from '../copies';
import { Loaded } from '../frame/Loaded';
import { useSave } from '../useSave';
import { type PageProps, useLoad } from '../page';
import { SWITCH_WORDS } from '../companyGroups';
import {
  baseGives,
  departmentsGive,
  positionGives,
  sameWhateverTheKeyOrder,
} from '../rightsParent';
import { PermissionEditor, withoutRights } from './PermissionEditor';
import { SaveBar } from '../components/organisms/SaveBar';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { NumberingFields, numberingTyped } from '../components/molecules/NumberingFields';
import { useSectionBack } from './sectionBack';
import classes from './settings.module.css';
import { draftOf as fieldsDraftOf, type FieldsDraft, savedFrom } from './StaffFieldsEditor';
import { OwnFieldsEditor, ownSaidByBoxes } from './OwnFieldsEditor';
import { PickBox } from './PickBox';

/** A unit being edited: `id` is absent until the BFF mints it, `key` tells the rows apart. */
type Draft = {
  key: number;
  id?: string;
  /** A saved department's colour slot; a new row has none until it is saved. */
  colourSlot?: number;
  name: string;
  permissions: PermissionLayer;
  extra: object;
};
type Outcome =
  | 'saved'
  | 'failed'
  | 'refused'
  | 'unitHeld'
  | 'conflict'
  | 'invalidFields'
  | 'invalidNumbering'
  | null;
type Kind = 'departments' | 'positions';

const draftOf = (units: readonly StaffUnit[], from: number): Draft[] =>
  units.map((unit, index) => ({ ...unit, key: from + index }));

/** What a layer that only allows keeps: a permission left unchecked, or loaded as `false`, is not stored at all. */
const allowed = (layer: PermissionLayer) =>
  Object.fromEntries(Object.entries(layer).filter(([, on]) => on === true)) as PermissionLayer;

/** A department stores what it allows, so a permission left unchecked, or loaded as `false`, is not
 * stored at all: the one place that is done. Where the company holds the layer everybody has, a department
 * stores what differs from it, so a right it takes away is kept as a refusal. */
const stored = (draft: Draft, kind: Kind, layered = false) => ({
  ...(draft.id ? { id: draft.id } : {}),
  name: draft.name,
  extra: draft.extra as Record<string, unknown>,
  permissions: kind === 'departments' && !layered ? allowed(draft.permissions) : draft.permissions,
});

type ListProps = {
  kind: Kind;
  drafts: Draft[];
  /** The departments' permissions as they stand in the form, unsaved ticks included: the level above a position. */
  departments: PermissionLayer[];
  /** The company's layer everybody has as it stands in the form, where the company holds one: the level above a department. */
  base?: PermissionLayer;
  onChange: (drafts: Draft[]) => void;
  nextKey: () => number;
  /** How many people who still work hold a unit; none until the counts are held. */
  countOf: CountOf | null;
  open: string | null;
  onOpen: (row: string | null) => void;
  /** The company has said who presses some step: a department's rights say that such a step follows that. */
  stepsSet?: boolean;
  /** Rights the editors draw no tick for. */
  without?: readonly PermissionId[];
};

function UnitList({
  kind,
  drafts,
  departments,
  base,
  onChange,
  nextKey,
  countOf,
  open,
  onOpen,
  stepsSet,
  without,
}: ListProps) {
  const { t } = useTranslation();
  /** For a row not saved yet: the row whose rights were copied into it, and the rights as they were copied. */
  const [copies, setCopies] = useState<Record<number, { from: number; layer: PermissionLayer }>>(
    {},
  );
  /** The rows whose name an earlier row already holds. */
  const twice = new Set(namesHeldTwice(drafts).map((index) => drafts[index]?.key));
  const change = (key: number, next: Partial<Draft>) =>
    onChange(drafts.map((draft) => (draft.key === key ? { ...draft, ...next } : draft)));
  /** How many people who still work hold this unit; a unit not yet saved has none. */
  const count = (draft: Draft) =>
    draft.id === undefined || countOf === null ? 0 : countOf(kind, draft.id);
  const rowOf = (draft: Draft) => {
    const row = `${kind}:${draft.key}`;
    const working = count(draft);
    const title = t(kind === 'departments' ? 'setup.newDepartment' : 'setup.newPosition');
    // the other rows that hold a name, as they stand in the form: where a new row can take its rights from
    const sources = drafts.filter((other) => other.key !== draft.key && other.name.trim() !== '');
    const copy = copies[draft.key];
    const chosen =
      copy &&
      sources.some((other) => other.key === copy.from) &&
      sameWhateverTheKeyOrder(draft.permissions, copy.layer)
        ? String(copy.from)
        : null;
    const copyRights = (value: string | null) => {
      // the box cannot be emptied (no clear, no deselect) and offers only these rows: the choice is always one of them
      const source = sources.find((other) => String(other.key) === value)!;
      const layer = { ...source.permissions };
      setCopies({ ...copies, [draft.key]: { from: source.key, layer } });
      change(draft.key, { permissions: layer });
    };
    return (
      <OpenableRow
        key={draft.key}
        name={draft.name || title}
        slot={kind === 'departments' ? draft.colourSlot : undefined}
        note={
          twice.has(draft.key) && open !== row
            ? t(kind === 'departments' ? 'setup.nameTakenDepartment' : 'setup.nameTakenPosition')
            : countOf === null || draft.id === undefined
              ? undefined
              : t(working === 1 ? 'setup.peopleOne' : 'setup.people', { count: working })
        }
        open={open === row}
        onToggle={() => onOpen(open === row ? null : row)}
        openLabel={t('setup.edit', { name: draft.name || title })}
      >
        <Stack gap="sm">
          <TextInput
            label={t('setup.name')}
            required
            value={draft.name}
            error={
              twice.has(draft.key)
                ? t(
                    kind === 'departments'
                      ? 'setup.nameTakenDepartment'
                      : 'setup.nameTakenPosition',
                  )
                : undefined
            }
            onChange={(event) => change(draft.key, { name: event.currentTarget.value })}
          />
          <Text {...TYPE.bodyStrong}>
            {t(kind === 'departments' ? 'setup.permsDepartment' : 'setup.permsPosition')}
          </Text>
          {stepsSet && <Text {...TYPE.caption}>{t('flow.who.byStep')}</Text>}
          {draft.id === undefined && sources.length > 0 && (
            <PickBox
              label={t('setup.copyFrom')}
              placeholder={t(
                kind === 'departments' ? 'setup.copyPickDepartment' : 'setup.copyPickPosition',
              )}
              allowDeselect={false}
              value={chosen}
              data={sources.map((other) => ({ value: String(other.key), label: other.name }))}
              onChange={copyRights}
            />
          )}
          <PermissionEditor
            kind={kind === 'departments' ? 'department' : 'position'}
            parent={
              kind === 'departments'
                ? base && ((id) => baseGives(base, id))
                : (id) =>
                    base ? positionGives(departments, base, id) : departmentsGive(departments, id)
            }
            againstBase={base !== undefined && (kind === 'departments' || departments.length === 0)}
            label={draft.name || title}
            fold
            without={without}
            layer={draft.permissions}
            onChange={(permissions) => change(draft.key, { permissions })}
          />
          <Group gap="sm" align="center">
            <DeleteButton
              name={draft.name || title}
              disabled={countOf === null || working > 0}
              plain={draft.id === undefined}
              unsaved={draft.id === undefined}
              label={`${t('setup.remove')} ${draft.name}`}
              onDelete={() => onChange(drafts.filter((other) => other.key !== draft.key))}
            />
            {working > 0 && (
              <Text {...TYPE.caption} style={{ flex: 1, minWidth: WIDTHS.reason }}>
                {t(kind === 'departments' ? 'setup.stillInDepartment' : 'setup.stillInPosition', {
                  count: working,
                })}
              </Text>
            )}
          </Group>
        </Stack>
      </OpenableRow>
    );
  };
  return (
    <RowList
      rows={drafts.map(rowOf)}
      addLabel={t(kind === 'departments' ? 'setup.add' : 'setup.addPosition')}
      onAdd={() => {
        const key = nextKey();
        onChange([...drafts, { key, name: '', permissions: {}, extra: {} }]);
        onOpen(`${kind}:${key}`);
      }}
      empty={t(kind === 'departments' ? 'setup.emptyDepartments' : 'setup.emptyPositions')}
    />
  );
}

/** How many people who still work hold the unit of this kind with this id. */
type CountOf = (kind: Kind, id: string) => number;

/** The page's own title, line and way back, drawn in place of the root's. */
type Head = Pick<ComponentProps<typeof PageHeader>, 'title' | 'back' | 'tag'>;

type FormProps = {
  setup: StaffSetup;
  /** The count of people in a unit, or `null` while the counts are not held: the note is gone and no unit can be removed. */
  countOf: CountOf | null;
  /** The page's own head, drawn in place of the root's: another screen's use of the root's form. */
  head?: Head;
  /** Whether the line of what credo turned on is drawn: the root is told it, credo's own console is not. */
  credoLine?: boolean;
  lead?: ReactNode; // the console's own first section: what credo turned on for the people
  /** The page's last re-read failed: the setup drawn is the one held before it. */
  stale?: boolean;
  saving: boolean;
  outcome: Outcome;
  onSave: (setup: SaveStaffSetupRequest['setup']) => void;
  /** The company has said who presses some step (`ListProps`). */
  stepsSet?: boolean;
  /** Rights with no tick in the editors: by default those of a company with no shop's place, which credo's console
   * draws whatever the company set. */
  without?: readonly PermissionId[];
  /** The fields or the numbering are not ones the BFF would take: nothing is sent. */
  onRefused: (outcome: 'invalidFields' | 'invalidNumbering') => void;
  onReload: () => void;
};

export function StaffForm({
  setup,
  countOf,
  head,
  credoLine = true,
  lead,
  stale = false,
  saving,
  outcome,
  onSave,
  onRefused,
  onReload,
  stepsSet,
  without = withoutRights({}),
}: FormProps) {
  const { t } = useTranslation();
  const sectionBack = useSectionBack();
  const [first] = useState(() => ({
    departments: draftOf(setup.departments, 0),
    positions: draftOf(setup.positions, 1000),
    fields: fieldsDraftOf(setup),
    base: commonLayer(setup.base),
  }));
  // Where the company holds the layer everybody has, its rights are set here and the departments are read against them.
  const [base, setBase] = useState(first.base);
  const layered = first.base !== undefined;
  const [departments, setDepartments] = useState(first.departments);
  const [positions, setPositions] = useState(first.positions);
  const [fields, setFields] = useState<FieldsDraft>(first.fields);
  /** Raised at each refused press, so that the second is answered as the first. */
  const [refusals, setRefusals] = useState(0);
  const refusedAt = (of: Outcome) => (outcome === of ? refusals + 1 : 0);
  const [open, setOpen] = useState<string | null>(null);
  const [counter, setCounter] = useState(3000);
  const nextKey = () => {
    setCounter((n) => n + 1);
    return counter;
  };
  const credo = staffConfig(setup).fields;
  const on = SWITCH_WORDS.filter(([key]) => credo[key]).map(([, word]) => t(word));
  const typed = numberingTyped(fields);
  const departmentLayers = departments.map((draft) => draft.permissions);

  const same = sameWhateverTheKeyOrder;
  const changed = [
    first.base !== undefined &&
      base !== undefined &&
      !same(allowed(base), allowed(first.base)) &&
      t('setup.base'),
    !same(
      departments.map((draft) => stored(draft, 'departments', layered)),
      first.departments.map((draft) => stored(draft, 'departments', layered)),
    ) && t('setup.departments'),
    !same(
      positions.map((draft) => stored(draft, 'positions')),
      first.positions.map((draft) => stored(draft, 'positions')),
    ) && t('setup.positions'),
    !same(fields.own, first.fields.own) && t('setup.ownTitle'),
    !same([fields.prefix, fields.digits], [first.fields.prefix, first.fields.digits]) &&
      t('setup.numberingTitle'),
  ].filter((name): name is string => name !== false);

  /** A name held twice in a part: the second row says so, and nothing is saved while one stands. */
  const problem =
    namesHeldTwice(departments).length > 0
      ? t('setup.nameTakenDepartment')
      : namesHeldTwice(positions).length > 0
        ? t('setup.nameTakenPosition')
        : null;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (problem !== null) return;
    const kept = savedFrom(fields);
    if ('refused' in kept) {
      setRefusals((times) => times + 1);
      return onRefused(kept.refused === 'fields' ? 'invalidFields' : 'invalidNumbering');
    }
    onSave({
      departments: departments.map((draft) => stored(draft, 'departments', layered)),
      positions: positions.map((draft) => stored(draft, 'positions')),
      ...(base !== undefined ? { base: allowed(base) } : {}),
      ...kept,
      extra: setup.extra,
    });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        <PageHeader
          title={head?.title ?? t('settings.group.staff.name')}
          back={head?.back ?? sectionBack}
          tag={head?.tag}
        />
        <CopyFailed failed={stale} />
        <SaveMessage
          outcome={
            outcome === 'invalidFields' || outcome === 'invalidNumbering' || outcome === 'unitHeld'
              ? null
              : outcome
          }
          words={{
            saved: t('settings.savedMark'),
            failed: t('setup.saveFailed'),
            forbidden: t('setup.saveFailed'),
            // A unit with no name is the one other refusal the form can tell by itself.
            refused: t(
              [...departments, ...positions].some((unit) => unit.name.trim() === '')
                ? 'setup.nameMissing'
                : 'setup.saveRefused',
            ),
            conflict: t('setup.conflict'),
            reload: t('setup.conflictReload'),
          }}
          onReload={onReload}
        />
        {outcome === 'unitHeld' && (
          <FormMessage reveal kind="error">
            {t('setup.unitHeld')}
          </FormMessage>
        )}
        {outcome === 'invalidFields' && !ownSaidByBoxes(fields.own) && (
          <FormMessage reveal={refusedAt('invalidFields')} kind="error">
            {t('setup.ownInvalid')}
          </FormMessage>
        )}
        <Stack gap="lg" className={classes.sections}>
          {base !== undefined && (
            <SettingsSection title={t('setup.base')} split>
              <RowList
                rows={[
                  <OpenableRow
                    key="base"
                    name={t('setup.baseRow')}
                    open={open === 'base'}
                    onToggle={() => setOpen(open === 'base' ? null : 'base')}
                    openLabel={t('setup.edit', { name: t('setup.baseRow') })}
                  >
                    <PermissionEditor
                      kind="department"
                      label={t('setup.baseRow')}
                      fold
                      layer={base}
                      without={without}
                      onChange={setBase}
                    />
                  </OpenableRow>,
                ]}
                empty={t('setup.none')}
              />
            </SettingsSection>
          )}
          {lead}
          {credoLine && (
            <SettingsSection title={t('setup.extraTitle')} split>
              <Text size="sm">
                {on.length > 0
                  ? t('setup.switchesOn', { items: on.join(', ') })
                  : t('setup.switchesNone')}
              </Text>
            </SettingsSection>
          )}
          <SettingsSection
            title={t('setup.departments')}
            split
            fold={{
              line:
                departments.length === 0
                  ? t('setup.emptyDepartments')
                  : t(
                      departments.length === 1
                        ? 'setup.foldDepartmentsOne'
                        : 'setup.foldDepartments',
                      {
                        count: departments.length,
                      },
                    ),
              opens: namesHeldTwice(departments).length > 0,
            }}
          >
            <UnitList
              kind="departments"
              stepsSet={stepsSet}
              drafts={departments}
              departments={departmentLayers}
              base={base}
              onChange={setDepartments}
              nextKey={nextKey}
              countOf={countOf}
              open={open}
              onOpen={setOpen}
              without={without}
            />
          </SettingsSection>
          <SettingsSection
            title={t('setup.positions')}
            split
            fold={{
              line:
                positions.length === 0
                  ? t('setup.emptyPositions')
                  : t(positions.length === 1 ? 'setup.foldPositionsOne' : 'setup.foldPositions', {
                      count: positions.length,
                    }),
              opens: namesHeldTwice(positions).length > 0,
            }}
          >
            <UnitList
              kind="positions"
              drafts={positions}
              departments={departmentLayers}
              base={base}
              onChange={setPositions}
              nextKey={nextKey}
              countOf={countOf}
              open={open}
              onOpen={setOpen}
              without={without}
            />
          </SettingsSection>
          <SettingsSection
            title={t('setup.ownTitle')}
            id="own"
            split
            fold={{
              line:
                fields.own.length === 0
                  ? t('setup.emptyFields')
                  : t(fields.own.length === 1 ? 'setup.foldFieldsOne' : 'setup.foldFields', {
                      count: fields.own.length,
                    }),
              opens: refusedAt('invalidFields'),
            }}
          >
            <OwnFieldsEditor
              fields={fields.own}
              refused={refusedAt('invalidFields')}
              kinds={STAFF_FIELD_KINDS}
              onChange={(own) => setFields({ ...fields, own })}
              nextKey={nextKey}
              open={open}
              onOpen={setOpen}
            />
          </SettingsSection>
          <SettingsSection
            title={t('setup.numberingTitle')}
            split
            fold={{
              line: typed.success
                ? t('setup.numberingExample', { code: nextCode(typed.data, []) })
                : '',
              opens: refusedAt('invalidNumbering'),
            }}
          >
            <NumberingFields
              refused={refusedAt('invalidNumbering')}
              value={fields}
              onChange={({ prefix, digits }) => setFields({ ...fields, prefix, digits })}
              example={(numbering) =>
                t('setup.numberingExample', { code: nextCode(numbering, []) })
              }
            />
          </SettingsSection>
        </Stack>
        {changed.length > 0 && (
          <SaveBar
            fields={changed}
            // its parts, not what was changed in them: no number
            count={false}
            problem={problem}
            busy={saving}
            onUndo={() => {
              setDepartments(first.departments);
              setPositions(first.positions);
              setFields(first.fields);
              setBase(first.base);
              setOpen(null);
            }}
          />
        )}
      </Stack>
    </form>
  );
}

/** The count of working people in a unit, from the staff copy's people; `null` until they are held. */
const countOfPeople = (people: EmployeeDoc[] | null): CountOf | null =>
  people === null
    ? null
    : (kind, id) =>
        people.filter(
          (doc) =>
            !doc.employee.archived &&
            (kind === 'departments' ? doc.employee.department : doc.employee.position)?.id === id,
        ).length;

/** The root's page for what the company records of its people, in Settings: credo's switches in one plain sentence (drawn open on a phone too: a fold of one sentence would give no more than its own line), departments and positions with the people in each, the company's own fields, the sign-in ways and the numbering. It keeps its own record and saves on its own version; an outcome that is not "saved" keeps what was typed. */
export function StaffSettings(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const sectionBack = useSectionBack();
  const loaded = useLoad(['staff-setup-doc'], () => api.getStaffSetup(), page);
  const copy = useStaff(page);
  const stepsSet = limitsPresses(useCopy('list-fields', page).data?.presses);
  const write = useSave<undefined>(page, { refusedOn400: true });
  /** What the form itself or a saved write says; a failed one is `write`'s. */
  const [said, setSaid] = useState<Outcome>(null);
  const outcome: Outcome =
    write.outcome === null
      ? said
      : write.outcome.kind === 'forbidden'
        ? 'failed'
        : write.detail === UNIT_HELD
          ? 'unitHeld'
          : write.outcome.kind;
  const doc = loaded.data;

  async function save(setup: SaveStaffSetupRequest['setup'], version: string) {
    setSaid(null);
    const result = await write.run(() => api.saveStaffSetup(setup, version));
    if (result) {
      loaded.put(result.doc);
      setSaid('saved');
    }
  }

  return (
    <Stack gap="lg">
      {/* The form draws its own head; until the setup reads (or when it fails to), this one keeps the way back. */}
      {!doc && <PageHeader title={t('settings.group.staff.name')} back={sectionBack} />}
      <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
        {doc && (
          <StaffForm
            key={doc.version}
            setup={doc.setup}
            countOf={countOfPeople(copy.data?.people ?? null)}
            stale={loaded.checkFailed}
            stepsSet={stepsSet}
            without={withoutRights(page)}
            saving={write.busy}
            outcome={outcome}
            onSave={(setup) => void save(setup, doc.version)}
            onRefused={setSaid}
            onReload={() => {
              write.clear();
              setSaid(null);
              loaded.reload();
            }}
          />
        )}
      </Loaded>
    </Stack>
  );
}
