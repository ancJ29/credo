import {
  commonLayer,
  driversOf,
  type PermissionLayer,
  type SaveStaffSetupRequest,
  type StaffSetup,
  type Employee,
} from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { TickList } from '../components/atoms/TickList';
import { ActionButton } from '../components/atoms/ActionButton';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { TYPE } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { useStaff } from '../sees';
import { settingsAddress } from '../settingsGroups';
import { useSave } from '../useSave';

/** The right that makes a person one the office may name as a delivery's driver. */
const RIGHT = 'deliveries.canDeliver';

type Outcome = 'saved' | 'failed' | 'refused' | 'conflict' | null;

/** Whether a department's own layer, read over the company's layer everybody has, allows the right. */
const gives = (layer: PermissionLayer, base: PermissionLayer | undefined) =>
  layer[RIGHT] ?? base?.[RIGHT] === true;

/** The setup as the BFF takes it, the one department's tick laid on its layer alone: where the company's layer
 * already gives the right, a tick equal to it is stored as none, as Staff does; every other unit, right and
 * part is sent as it was read. */
export function withTicks(
  setup: StaffSetup,
  ticks: Readonly<Record<string, boolean>>,
): SaveStaffSetupRequest['setup'] {
  const base = commonLayer(setup.base);
  const unit = ({ id, name, extra, permissions }: StaffSetup['departments'][number]) => ({
    id,
    name,
    extra,
    permissions,
  });
  return {
    departments: setup.departments.map((department) => {
      const stored = unit(department);
      const tick = ticks[department.id];
      if (tick === undefined || tick === gives(department.permissions, base)) return stored;
      const { [RIGHT]: _dropped, ...others } = stored.permissions;
      return {
        ...stored,
        permissions: tick === (base?.[RIGHT] === true) ? others : { ...others, [RIGHT]: tick },
      };
    }),
    positions: setup.positions.map(({ id, name, extra, permissions }) => ({
      id,
      name,
      extra,
      permissions,
    })),
    ...(setup.base !== undefined ? { base: setup.base } : {}),
    ...(setup.customFields !== undefined ? { customFields: setup.customFields } : {}),
    ...(setup.numbering !== undefined ? { numbering: setup.numbering } : {}),
    extra: setup.extra,
  };
}

type FormProps = {
  setup: StaffSetup;
  /** The company's people, whom the right gives today are named below the ticks; none (the console reads no person of a company) draws the ticks alone. */
  people?: readonly Employee[] | undefined;
  saving: boolean;
  outcome: Outcome;
  onSave: (setup: SaveStaffSetupRequest['setup']) => void;
  onReload: () => void;
};

/** The drivers' departments as ticks, saved through the staff setup: the root's own part, and the console's over a client's. */
export function DriversForm({ setup, people, saving, outcome, onSave, onReload }: FormProps) {
  const { t } = useTranslation();
  const base = commonLayer(setup.base);
  const [first] = useState(() =>
    Object.fromEntries(
      setup.departments.map((department) => [department.id, gives(department.permissions, base)]),
    ),
  );
  const [ticks, setTicks] = useState<Record<string, boolean>>(first);
  const changed = setup.departments.some(
    (department) => ticks[department.id] !== first[department.id],
  );

  const drivers = people ? driversOf(setup, people) : [];
  /** The fold's grey line: the departments ticked. */
  const ticked = setup.departments.filter(({ id }) => ticks[id]).map(({ name }) => name);
  const line =
    setup.departments.length === 0
      ? t('setup.none')
      : ticked.join(', ') || t('settings.prices.unset');
  /** The people the right gives through a position or their own rights, outside the departments ticked (the
   * owner is always one, and is not counted). Once a department is ticked a person with no department is no
   * driver, so none is counted. */
  const besides = people
    ? drivers.filter(({ id }) => {
        const person = people.find((one) => one.id === id)!;
        const department = setup.departments.find((one) => one.id === person.department?.id);
        return (
          person.owner !== true && !(department ? first[department.id] : base?.[RIGHT] === true)
        );
      }).length
    : 0;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSave(withTicks(setup, ticks));
  };

  return (
    <form onSubmit={submit} noValidate>
      <SettingsSection
        title={t('drivers.title')}
        split
        // A save draws the form anew (its version): what it came to is inside, so the fold opens on it.
        fold={{ line, opens: outcome !== null }}
      >
        <Stack gap="sm">
          <SaveMessage
            outcome={outcome}
            words={{
              saved: t('settings.savedMark'),
              failed: t('setup.saveFailed'),
              forbidden: t('setup.saveFailed'),
              refused: t('setup.saveRefused'),
              conflict: t('setup.conflict'),
              reload: t('setup.conflictReload'),
            }}
            onReload={onReload}
          />
          {/* A department's untick is stored as a refusal, so the line holds only while all are ticked. */}
          {base?.[RIGHT] === true && setup.departments.every(({ id }) => ticks[id]) && (
            <Text size="sm">{t('drivers.everybody')}</Text>
          )}
          {setup.departments.length === 0 ? (
            <Text {...TYPE.caption}>{t('setup.none')}</Text>
          ) : (
            <TickList
              items={setup.departments.map((department) => ({
                key: department.id,
                label: department.name,
                ticked: ticks[department.id],
              }))}
              onChange={(id, ticked) => setTicks({ ...ticks, [id]: ticked })}
              spacing="close"
            />
          )}
          {besides > 0 && (
            <Text size="sm">
              {t(besides === 1 ? 'drivers.besidesOne' : 'drivers.besides', { count: besides })}{' '}
              <Anchor component={Link} to={settingsAddress('staff')} inherit>
                {t('settings.group.staff.name')}
              </Anchor>
            </Text>
          )}
          {people && (
            <Text size="sm">
              {drivers.length === 0
                ? t('drivers.nobody')
                : t('drivers.names', { names: drivers.map(({ name }) => name).join(', ') })}
            </Text>
          )}
          {changed && (
            <div>
              <ActionButton meaning="main" submit busy={saving}>
                {t('drivers.save')}
              </ActionButton>
            </div>
          )}
        </Stack>
      </SettingsSection>
    </form>
  );
}

/** The root's choice, in Settings > Delivery requests, of which departments may be named a delivery's driver:
 * the one right Staff ticks per department, read and written through the staff setup on its own version, with
 * the people it gives today named below. */
export function DeliveryDrivers(page: PageProps) {
  const { api } = page;
  const loaded = useLoad(['staff-setup-doc'], () => api.getStaffSetup(), page);
  const copy = useStaff(page);
  // A save, failed or not, empties the staff copy so it is read again (`DROPS_COPY`): the people last read stay
  // drawn meanwhile, or the form would be drawn anew and lose the ticks a failed save is to keep.
  const [held, setHeld] = useState(copy.data);
  if (copy.data && copy.data !== held) setHeld(copy.data);
  const staff = copy.data ?? held;
  const write = useSave<undefined>(page, { refusedOn400: true });
  const [saved, setSaved] = useState(false);
  const doc = loaded.data;
  const outcome: Outcome =
    write.outcome === null
      ? saved
        ? 'saved'
        : null
      : write.outcome.kind === 'forbidden'
        ? 'failed'
        : write.outcome.kind;

  async function save(setup: SaveStaffSetupRequest['setup'], version: string) {
    setSaved(false);
    const result = await write.run(() => api.saveStaffSetup(setup, version));
    if (result) {
      loaded.put(result.doc);
      setSaved(true);
    }
  }

  return (
    <Loaded
      status={doc ? (staff ? 'ready' : copy.status) : loaded.status}
      onRetry={doc ? copy.reload : loaded.reload}
    >
      {doc && staff && (
        <DriversForm
          key={doc.version}
          setup={doc.setup}
          people={staff.people.map(({ employee }) => employee)}
          saving={write.busy}
          outcome={outcome}
          onSave={(setup) => void save(setup, doc.version)}
          onReload={() => {
            write.clear();
            setSaved(false);
            loaded.reload();
          }}
        />
      )}
    </Loaded>
  );
}
