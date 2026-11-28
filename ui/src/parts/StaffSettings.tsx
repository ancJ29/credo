import {
  type EmployeeDoc,
  nextCode,
  type PermissionLayer,
  type SaveStaffSetupRequest,
  type StaffSetup,
  staffConfig,
} from '@credo/shared';
import { Checkbox, Group, Stack, Text, TextInput } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { OpenableRow } from '../components/molecules/OpenableRow';
import { PageHeader } from '../components/organisms/PageHeader';
import { RowList } from '../components/organisms/RowList';
import { useCopy } from '../copies';
import { Loaded } from '../frame/Loaded';
import { type PageProps, refusal, useLoad } from '../page';
import { PermissionEditor } from './PermissionEditor';
import { SettingsSaveBar } from './SettingsSaveBar';
import { SettingsSection } from './SettingsSection';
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
  name: string;
  permissions: PermissionLayer;
  extra: object;
};
type Outcome =
  'saved' | 'failed' | 'refused' | 'conflict' | 'invalidFields' | 'invalidNumbering' | null;
type Kind = 'departments' | 'positions';

const draftOf = (units: StaffSetup['departments'], from: number): Draft[] =>
  units.map((unit, index) => ({ ...unit, key: from + index }));

/** A department stores what it allows, so a permission left unchecked, or loaded as `false`, is not
 * stored at all: the one place that is done. */
const stored = (draft: Draft, kind: Kind) => ({
  ...(draft.id ? { id: draft.id } : {}),
  name: draft.name,
  extra: draft.extra as Record<string, unknown>,
  permissions:
    kind === 'departments'
      ? (Object.fromEntries(
          Object.entries(draft.permissions).filter(([, allowed]) => allowed === true),
        ) as PermissionLayer)
      : draft.permissions,
});

/** The switches credo turned on, each with the word that names it. */
const SWITCH_WORDS = [
  ['shortName', 'setup.fieldShortName'],
  ['avatar', 'setup.fieldPhoto'],
  ['personalPhone', 'setup.fieldPersonalPhone'],
  ['idCard', 'setup.fieldIdCard'],
  ['licence', 'setup.fieldLicence'],
  ['birthDate', 'setup.fieldBirthDate'],
  ['startDate', 'setup.fieldStartDate'],
  ['address', 'setup.fieldAddress'],
] as const;

type ListProps = {
  kind: Kind;
  drafts: Draft[];
  onChange: (drafts: Draft[]) => void;
  nextKey: () => number;
  /** The people who still work, from the staff copy; none until it is held. */
  people: EmployeeDoc[] | null;
  open: string | null;
  onOpen: (row: string | null) => void;
};

function UnitList({ kind, drafts, onChange, nextKey, people, open, onOpen }: ListProps) {
  const { t } = useTranslation();
  /** The row whose removal was refused. */
  const [refused, setRefused] = useState<number | null>(null);
  const change = (key: number, next: Partial<Draft>) =>
    onChange(drafts.map((draft) => (draft.key === key ? { ...draft, ...next } : draft)));
  /** How many people who still work hold this unit; a unit not yet saved has none. */
  const count = (draft: Draft) =>
    draft.id === undefined
      ? 0
      : (people ?? []).filter(
          (doc) =>
            !doc.employee.archived &&
            (kind === 'departments' ? doc.employee.department : doc.employee.position)?.id ===
              draft.id,
        ).length;
  const rowOf = (draft: Draft) => {
    const row = `${kind}:${draft.key}`;
    const working = count(draft);
    return (
      <OpenableRow
        key={draft.key}
        name={draft.name || t('setup.name')}
        note={
          people === null || draft.id === undefined
            ? undefined
            : t(working === 1 ? 'setup.peopleOne' : 'setup.people', { count: working })
        }
        open={open === row}
        onToggle={() => onOpen(open === row ? null : row)}
        openLabel={t('setup.edit', { name: draft.name || t('setup.name') })}
      >
        <Stack gap="sm">
          <TextInput
            label={t('setup.name')}
            required
            value={draft.name}
            onChange={(event) => change(draft.key, { name: event.currentTarget.value })}
          />
          <PermissionEditor
            mode={kind === 'departments' ? 'allow' : 'each'}
            label={draft.name || t('setup.name')}
            layer={draft.permissions}
            onChange={(permissions) => change(draft.key, { permissions })}
          />
          {refused === draft.key && working > 0 && (
            <FormMessage kind="warning">{t('setup.stillPeople', { count: working })}</FormMessage>
          )}
          <ActionButton
            meaning="other"
            disabled={people === null}
            label={`${t('setup.remove')} ${draft.name}`}
            onClick={() => {
              if (working > 0) return setRefused(draft.key);
              onChange(drafts.filter((other) => other.key !== draft.key));
            }}
          >
            {t('setup.remove')}
          </ActionButton>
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

type FormProps = {
  setup: StaffSetup;
  people: EmployeeDoc[] | null;
  saving: boolean;
  outcome: Outcome;
  onSave: (setup: SaveStaffSetupRequest['setup']) => void;
  /** The fields or the numbering are not ones the BFF would take: nothing is sent. */
  onRefused: (outcome: 'invalidFields' | 'invalidNumbering') => void;
  onReload: () => void;
};

function StaffForm({ setup, people, saving, outcome, onSave, onRefused, onReload }: FormProps) {
  const { t } = useTranslation();
  const [first] = useState(() => ({
    departments: draftOf(setup.departments, 0),
    positions: draftOf(setup.positions, 1000),
    fields: fieldsDraftOf(setup),
  }));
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
  const numbering = numberingOf(fields);
  const example = numbering.success ? nextCode(numbering.data, []) : null;

  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const signIns = ({ email, qr, passkey }: FieldsDraft['fields']) => [email, qr, passkey];
  const changed = [
    !same(
      departments.map((draft) => stored(draft, 'departments')),
      first.departments.map((draft) => stored(draft, 'departments')),
    ) && t('setup.departments'),
    !same(
      positions.map((draft) => stored(draft, 'positions')),
      first.positions.map((draft) => stored(draft, 'positions')),
    ) && t('setup.positions'),
    !same(fields.own, first.fields.own) && t('setup.ownTitle'),
    !same(signIns(fields.fields), signIns(first.fields.fields)) && t('setup.signInsTitle'),
    !same([fields.prefix, fields.digits], [first.fields.prefix, first.fields.digits]) &&
      t('setup.numberingTitle'),
  ].filter((name): name is string => name !== false);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const kept = savedFrom(fields);
    if ('refused' in kept) {
      return onRefused(kept.refused === 'fields' ? 'invalidFields' : 'invalidNumbering');
    }
    onSave({
      departments: departments.map((draft) => stored(draft, 'departments')),
      positions: positions.map((draft) => stored(draft, 'positions')),
      ...kept,
      extra: setup.extra,
    });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        <PageHeader
          title={t('settings.group.staff.name')}
          subtitle={t('settings.group.staff.line')}
        />
        {outcome === 'saved' && <FormMessage kind="saved">{t('setup.saved')}</FormMessage>}
        {outcome === 'failed' && <FormMessage kind="error">{t('setup.saveFailed')}</FormMessage>}
        {outcome === 'refused' && <FormMessage kind="error">{t('setup.saveRefused')}</FormMessage>}
        {(outcome === 'invalidFields' || outcome === 'invalidNumbering') && (
          <FormMessage kind="error">
            {t(outcome === 'invalidFields' ? 'setup.ownInvalid' : 'setup.numberingInvalid')}
          </FormMessage>
        )}
        {outcome === 'conflict' && (
          <FormMessage
            kind="warning"
            act={
              <ActionButton meaning="other" onClick={onReload}>
                {t('setup.conflictReload')}
              </ActionButton>
            }
          >
            {t('setup.conflict')}
          </FormMessage>
        )}
        <Stack gap="lg" className={classes.sections}>
          <SettingsSection title={t('setup.extraTitle')} line={t('setup.extraLine')} beside>
            <FormMessage kind="info" standing>
              {on.length > 0
                ? t('setup.switchesOn', { items: on.join(', ') })
                : t('setup.switchesNone')}
            </FormMessage>
          </SettingsSection>
          <SettingsSection title={t('setup.departments')} line={t('setup.departmentsLine')} beside>
            <UnitList
              kind="departments"
              drafts={departments}
              onChange={setDepartments}
              nextKey={nextKey}
              people={people}
              open={open}
              onOpen={setOpen}
            />
          </SettingsSection>
          <SettingsSection title={t('setup.positions')} line={t('setup.positionsLine')} beside>
            <UnitList
              kind="positions"
              drafts={positions}
              onChange={setPositions}
              nextKey={nextKey}
              people={people}
              open={open}
              onOpen={setOpen}
            />
          </SettingsSection>
          <SettingsSection title={t('setup.ownTitle')} line={t('setup.ownLine')} beside>
            <RowList
              rows={fields.own.map((field) => {
                const row = `own:${field.key}`;
                const name = field.vi || field.id || t('setup.ownKey');
                return (
                  <OpenableRow
                    key={field.key}
                    name={name}
                    mark={t(kindWord(field.kind))}
                    tick={{
                      label: `${t('setup.ownInList')}: ${name}`,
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
                      <ActionButton
                        meaning="other"
                        label={`${t('setup.remove')} ${field.id || t('setup.ownKey')}`}
                        onClick={() =>
                          setFields({
                            ...fields,
                            own: fields.own.filter((other) => other.key !== field.key),
                          })
                        }
                      >
                        {t('setup.remove')}
                      </ActionButton>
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
            />
          </SettingsSection>
          <SettingsSection title={t('setup.signInsTitle')} line={t('setup.signInsLine')} beside>
            <Stack gap="sm">
              {(
                [
                  ['email', 'setup.fieldEmail'],
                  ['qr', 'setup.fieldQr'],
                  ['passkey', 'setup.fieldPasskey'],
                ] as const
              ).map(([key, word]) => (
                <Checkbox
                  key={key}
                  label={t(word)}
                  checked={fields.fields[key]}
                  onChange={(event) =>
                    setFields({
                      ...fields,
                      fields: { ...fields.fields, [key]: event.currentTarget.checked },
                    })
                  }
                />
              ))}
            </Stack>
          </SettingsSection>
          <SettingsSection title={t('setup.numberingTitle')} line={t('setup.numberingLine')} beside>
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
          <SettingsSaveBar
            group={t('settings.group.staff.name')}
            fields={changed}
            problem={null}
            saving={saving}
            onUndo={() => {
              setDepartments(first.departments);
              setPositions(first.positions);
              setFields(first.fields);
              setOpen(null);
            }}
          />
        )}
      </Stack>
    </form>
  );
}

/** The root's page for what the company records of its people, in Settings: credo's switches in one line, departments and positions with the people in each, the company's own fields, the sign-in ways and the numbering. It keeps its own record and saves on its own version; an outcome that is not "saved" keeps what was typed. */
export function StaffSettings(page: PageProps) {
  const { api } = page;
  const loaded = useLoad(['staff-setup-doc'], () => api.getStaffSetup(), page);
  const copy = useCopy('staff', page);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<typeof loaded.data>(null);
  const doc = saved ?? loaded.data;

  async function save(setup: SaveStaffSetupRequest['setup'], version: string) {
    setSaving(true);
    setOutcome(null);
    try {
      const result = await api.saveStaffSetup(setup, version);
      if (result.kind === 'saved') setSaved(result.doc);
      setOutcome(result.kind === 'saved' ? 'saved' : 'conflict');
    } catch (error) {
      refusal(error, page);
      setOutcome(error instanceof ApiError && error.status === 400 ? 'refused' : 'failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Loaded status={doc ? 'ready' : loaded.status} onRetry={loaded.reload}>
      {doc && (
        <StaffForm
          key={doc.version}
          setup={doc.setup}
          people={copy.data?.people ?? null}
          saving={saving}
          outcome={outcome}
          onSave={(setup) => void save(setup, doc.version)}
          onRefused={setOutcome}
          onReload={() => {
            setSaved(null);
            setOutcome(null);
            loaded.reload();
          }}
        />
      )}
    </Loaded>
  );
}
