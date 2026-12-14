import {
  type EmployeeDoc,
  namesHeldTwice,
  nextCode,
  type PermissionLayer,
  type SaveStaffSetupRequest,
  type StaffSetup,
  staffConfig,
  type StaffUnit,
} from '@credo/shared';
import { Group, Select, Stack, Text, TextInput } from '@mantine/core';
import { type ComponentProps, type SubmitEvent, useState } from 'react';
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
import { PermissionEditor } from './PermissionEditor';
import { SaveBar } from '../components/organisms/SaveBar';
import { SettingsSection } from '../components/atoms/SettingsSection';
import { settingsAddress } from '../settingsGroups';
import classes from './settings.module.css';
import {
  draftOf as fieldsDraftOf,
  type FieldsDraft,
  kindWord,
  numberingOf,
  type OwnDraft,
  OwnFieldInputs,
  savedFrom,
} from './StaffFieldsEditor';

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
  'saved' | 'failed' | 'refused' | 'conflict' | 'invalidFields' | 'invalidNumbering' | null;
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
      const source = sources.find((other) => String(other.key) === value);
      if (!source) return;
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
          {draft.id === undefined && sources.length > 0 && (
            <Select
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
            layer={draft.permissions}
            onChange={(permissions) => change(draft.key, { permissions })}
          />
          <Group gap="sm" align="center">
            <DeleteButton
              name={draft.name || title}
              disabled={countOf === null || working > 0}
              plain={draft.id === undefined}
              label={`${t('setup.remove')} ${draft.name}`}
              onDelete={() => onChange(drafts.filter((other) => other.key !== draft.key))}
            />
            {working > 0 && (
              <Text {...TYPE.caption} style={{ flex: 1, minWidth: WIDTHS.reason }}>
                {t('setup.stillPeople', { count: working })}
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
      empty={t('setup.none')}
    />
  );
}

/** How many people who still work hold the unit of this kind with this id. */
type CountOf = (kind: Kind, id: string) => number;

/** The page's own title, line and way back, drawn in place of the root's. */
type Head = Pick<ComponentProps<typeof PageHeader>, 'title' | 'subtitle' | 'back'>;

type FormProps = {
  setup: StaffSetup;
  /** The count of people in a unit, or `null` while the counts are not held: the note is gone and no unit can be removed. */
  countOf: CountOf | null;
  /** The page's own head, drawn in place of the root's: another screen's use of the root's form. */
  head?: Head;
  /** Whether the line of what credo turned on is drawn: the root is told it, credo's own console is not. */
  credoLine?: boolean;
  /** The page's last re-read failed: the setup drawn is the one held before it. */
  stale?: boolean;
  saving: boolean;
  outcome: Outcome;
  onSave: (setup: SaveStaffSetupRequest['setup']) => void;
  /** The fields or the numbering are not ones the BFF would take: nothing is sent. */
  onRefused: (outcome: 'invalidFields' | 'invalidNumbering') => void;
  onReload: () => void;
};

export function StaffForm({
  setup,
  countOf,
  head,
  credoLine = true,
  stale = false,
  saving,
  outcome,
  onSave,
  onRefused,
  onReload,
}: FormProps) {
  const { t } = useTranslation();
  const [first] = useState(() => ({
    departments: draftOf(setup.departments, 0),
    positions: draftOf(setup.positions, 1000),
    fields: fieldsDraftOf(setup),
    base: setup.base,
  }));
  // Where the company holds the layer everybody has, its rights are set here and the departments are read against them.
  const [base, setBase] = useState(first.base);
  const layered = first.base !== undefined;
  const [departments, setDepartments] = useState(first.departments);
  const [positions, setPositions] = useState(first.positions);
  const [fields, setFields] = useState<FieldsDraft>(first.fields);
  const [open, setOpen] = useState<string | null>(null);
  const [counter, setCounter] = useState(3000);
  const nextKey = () => {
    setCounter((n) => n + 1);
    return counter;
  };
  const changeField = (key: number, next: Partial<OwnDraft>) =>
    setFields({
      ...fields,
      own: fields.own.map((field) => (field.key === key ? { ...field, ...next } : field)),
    });
  const credo = staffConfig(setup).fields;
  const on = SWITCH_WORDS.filter(([key]) => credo[key]).map(([, word]) => t(word));
  const departmentLayers = departments.map((draft) => draft.permissions);
  const numbering = numberingOf(fields);
  const example = numbering.success ? nextCode(numbering.data, []) : null;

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
          subtitle={head?.subtitle}
          back={head?.back ?? { href: settingsAddress(), children: t('settings.title') }}
        />
        <CopyFailed failed={stale} />
        <SaveMessage
          outcome={outcome === 'invalidFields' || outcome === 'invalidNumbering' ? null : outcome}
          words={{
            saved: t('setup.saved'),
            failed: t('setup.saveFailed'),
            forbidden: t('setup.saveFailed'),
            refused: t('setup.saveRefused'),
            conflict: t('setup.conflict'),
            reload: t('setup.conflictReload'),
          }}
          onReload={onReload}
        />
        {(outcome === 'invalidFields' || outcome === 'invalidNumbering') && (
          <FormMessage kind="error">
            {t(outcome === 'invalidFields' ? 'setup.ownInvalid' : 'setup.numberingInvalid')}
          </FormMessage>
        )}
        <Stack gap="lg" className={classes.sections}>
          {base !== undefined && (
            <SettingsSection title={t('setup.base')} line={t('setup.baseLine')} split>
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
                      layer={base}
                      onChange={setBase}
                    />
                  </OpenableRow>,
                ]}
                empty={t('setup.none')}
              />
            </SettingsSection>
          )}
          {credoLine && (
            <SettingsSection title={t('setup.extraTitle')} split>
              <FormMessage kind="info" standing>
                {on.length > 0
                  ? t('setup.switchesOn', { items: on.join(', ') })
                  : t('setup.switchesNone')}
              </FormMessage>
            </SettingsSection>
          )}
          <SettingsSection title={t('setup.departments')} line={t('setup.departmentsLine')} split>
            <UnitList
              kind="departments"
              drafts={departments}
              departments={departmentLayers}
              base={base}
              onChange={setDepartments}
              nextKey={nextKey}
              countOf={countOf}
              open={open}
              onOpen={setOpen}
            />
          </SettingsSection>
          <SettingsSection title={t('setup.positions')} split>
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
            />
          </SettingsSection>
          <SettingsSection title={t('setup.ownTitle')} id="own" split>
            <RowList
              rows={fields.own.map((field) => {
                const row = `own:${field.key}`;
                const name = field.vi || field.id || t('setup.newField');
                return (
                  <OpenableRow
                    key={field.key}
                    name={name}
                    mark={t(kindWord(field.kind))}
                    tick={{
                      label: `${t('setup.ownInList')}: ${name}`,
                      words: t('setup.ownInList'),
                      checked: field.inList,
                      onChange: (inList) => changeField(field.key, { inList }),
                    }}
                    open={open === row}
                    onToggle={() => setOpen(open === row ? null : row)}
                    openLabel={t('setup.edit', { name })}
                  >
                    <Stack gap="sm">
                      <OwnFieldInputs
                        field={field}
                        onChange={(next) => changeField(field.key, next)}
                        nextKey={nextKey}
                      />
                      <DeleteButton
                        name={name}
                        plain={!field.fixed}
                        label={`${t('setup.remove')} ${field.id || t('setup.newField')}`}
                        onDelete={() =>
                          setFields({
                            ...fields,
                            own: fields.own.filter((other) => other.key !== field.key),
                          })
                        }
                      />
                    </Stack>
                  </OpenableRow>
                );
              })}
              addLabel={t('setup.ownAdd')}
              onAdd={() => {
                const key = nextKey();
                setFields({
                  ...fields,
                  own: [
                    ...fields.own,
                    {
                      key,
                      fixed: false,
                      id: '',
                      vi: '',
                      en: '',
                      kind: 'text',
                      inList: false,
                      options: [],
                    },
                  ],
                });
                setOpen(`own:${key}`);
              }}
              empty={t('setup.none')}
              tickHead={t('setup.ownInList')}
            />
          </SettingsSection>
          <SettingsSection title={t('setup.numberingTitle')} line={t('setup.numberingLine')} split>
            <Stack gap="sm">
              <Group align="flex-start">
                <TextInput
                  label={t('setup.numberingPrefix')}
                  value={fields.prefix}
                  onChange={(event) => setFields({ ...fields, prefix: event.currentTarget.value })}
                />
                <TextInput
                  label={t('setup.numberingDigits')}
                  inputMode="numeric"
                  value={fields.digits}
                  onChange={(event) => setFields({ ...fields, digits: event.currentTarget.value })}
                />
              </Group>
              {example !== null && (
                <Text size="sm" c="dimmed">
                  {t('setup.numberingExample', { code: example })}
                </Text>
              )}
            </Stack>
          </SettingsSection>
        </Stack>
        {changed.length > 0 && (
          <SaveBar
            fields={changed}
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

/** The root's page for what the company records of its people, in Settings: credo's switches in one line, departments and positions with the people in each, the company's own fields, the sign-in ways and the numbering. It keeps its own record and saves on its own version; an outcome that is not "saved" keeps what was typed. */
export function StaffSettings(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const loaded = useLoad(['staff-setup-doc'], () => api.getStaffSetup(), page);
  const copy = useStaff(page);
  const write = useSave<undefined>(page, { refusedOn400: true });
  /** What the form itself or a saved write says; a failed one is `write`'s. */
  const [said, setSaid] = useState<Outcome>(null);
  const outcome: Outcome =
    write.outcome === null
      ? said
      : write.outcome.kind === 'forbidden'
        ? 'failed'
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
      {!doc && (
        <PageHeader
          title={t('settings.group.staff.name')}
          back={{ href: settingsAddress(), children: t('settings.title') }}
        />
      )}
      <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
        {doc && (
          <StaffForm
            key={doc.version}
            setup={doc.setup}
            countOf={countOfPeople(copy.data?.people ?? null)}
            stale={loaded.checkFailed}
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
