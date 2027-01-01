import {
  commonLayer,
  driversOf,
  type PermissionLayer,
  type SaveStaffSetupRequest,
  type StaffSetup,
  type Employee,
} from '@credo/shared';
import { Anchor, Box, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Caption } from '../components/atoms/Caption';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { TYPE } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { useStaff } from '../sees';
import { settingsAddress } from '../settingsAddress';
import { useSave } from '../useSave';
import { useSavePart } from './OneSaveBar';
import classes from './settings.module.css';

/** The right that makes a person one the office may name as a delivery's driver. */
const RIGHT = 'deliveries.canDeliver';
/** The right to sort a driver's day. */
const ARRANGE = 'deliveries.canArrange';
/** The right to see every delivery note, which sorting takes beside its own (`mayArrange`). */
const SEES = 'deliveries.canView';

type Outcome = 'saved' | 'failed' | 'refused' | 'conflict' | null;

type Right = typeof RIGHT | typeof ARRANGE | typeof SEES;
type Ticks = Readonly<Record<string, boolean>>;

/** Whether a department's own layer, read over the company's layer everybody has, allows the right. */
const gives = (layer: PermissionLayer, base: PermissionLayer | undefined, right: Right) =>
  layer[right] ?? base?.[right] === true;

/** A department's layer with a right's tick laid on it: as it was where the tick says nothing new, and stored as
 * none where it equals the company's layer, as Staff does. */
function ticked(
  layer: PermissionLayer,
  base: PermissionLayer | undefined,
  right: Right,
  tick: boolean | undefined,
): PermissionLayer {
  if (tick === undefined || tick === gives(layer, base, right)) return layer;
  const { [right]: _dropped, ...others } = layer;
  return tick === (base?.[right] === true) ? others : { ...others, [right]: tick };
}

/** The setup as the BFF takes it, each department's ticks of who drives and who sorts laid on its layer alone;
 * every other unit, right and part is sent as it was read. */
export function withTicks(
  setup: StaffSetup,
  drivers: Ticks,
  arrangers: Ticks = {},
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
      const driving = ticked(stored.permissions, base, RIGHT, drivers[department.id]);
      return {
        ...stored,
        permissions: ticked(driving, base, ARRANGE, arrangers[department.id]),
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
  /** Whether the company set its shop's place: with none no day is arranged, so who may is not asked. */
  arranging?: boolean;
  onSave: (setup: SaveStaffSetupRequest['setup']) => Promise<void>;
  onReload: () => void;
};

/** A right's ticks of the departments as they stand, and as the form was drawn. */
function useRightTicks(setup: StaffSetup, right: Right) {
  const base = commonLayer(setup.base);
  const [first] = useState<Ticks>(() =>
    Object.fromEntries(
      setup.departments.map((department) => [
        department.id,
        gives(department.permissions, base, right),
      ]),
    ),
  );
  const [ticks, setTicks] = useState(first);
  return {
    first,
    ticks,
    changed: setup.departments.some((department) => ticks[department.id] !== first[department.id]),
    set: (id: string, on: boolean) => setTicks({ ...ticks, [id]: on }),
    undo: () => setTicks(first),
    /** The departments ticked, by name. */
    names: setup.departments.filter(({ id }) => ticks[id]).map(({ name }) => name),
  };
}

/** One right's departments as ticks, or that there is none to tick; `lacking` is the line under a ticked one that the
 * tick alone does not serve. */
function DepartmentTicks({
  setup,
  ticks,
  onChange,
  lacking,
}: {
  setup: StaffSetup;
  ticks: Ticks;
  onChange: (id: string, on: boolean) => void;
  lacking?: (department: StaffSetup['departments'][number]) => string | undefined;
}) {
  const { t } = useTranslation();
  return setup.departments.length === 0 ? (
    <Text {...TYPE.caption}>{t('setup.emptyDepartments')}</Text>
  ) : (
    <TickList
      items={setup.departments.map((department) => ({
        key: department.id,
        label: department.name,
        ticked: ticks[department.id],
        description: ticks[department.id] ? lacking?.(department) : undefined,
      }))}
      onChange={onChange}
      spacing="close"
    />
  );
}

/** The drivers' departments as ticks, and where the company arranges its days those who may sort them, saved as one through the staff setup: the root's own part, and the console's over a client's. */
export function DriversForm({
  setup,
  people,
  saving,
  outcome,
  arranging = false,
  onSave,
  onReload,
}: FormProps) {
  const { t } = useTranslation();
  const base = commonLayer(setup.base);
  const drive = useRightTicks(setup, RIGHT);
  const arrange = useRightTicks(setup, ARRANGE);
  const { first, ticks } = drive;

  const drivers = people ? driversOf(setup, people) : [];
  /** A fold's grey line: the departments ticked. */
  const lineOf = (names: readonly string[]) =>
    setup.departments.length === 0
      ? t('setup.emptyDepartments')
      : names.join(', ') || t('settings.prices.unset');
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

  const submit = useSavePart({
    changed: drive.changed || arrange.changed,
    busy: saving,
    save: () => onSave(withTicks(setup, ticks, arrange.ticks)),
    undo: () => {
      drive.undo();
      arrange.undo();
    },
  });

  return (
    // The two sections are parted as the page's sections are: they are this form's own children.
    <Box
      component="form"
      onSubmit={submit}
      noValidate
      className={classes.sections}
      display="flex"
      style={{ flexDirection: 'column', gap: 'var(--mantine-spacing-lg)' }}
    >
      <SettingsSection
        title={t('drivers.title')}
        split
        // A save draws the form anew (its version): what it came to is inside, so the fold opens on it.
        fold={{ line: lineOf(drive.names), opens: outcome !== null }}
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
          {/* the owner is a driver whatever is ticked, once in a department: said where the names show it, and
              where no person is read (the console) with that condition */}
          {people
            ? drivers.some(({ id }) => people.find((one) => one.id === id)?.owner === true) && (
                <Caption>{t('drivers.ownerAlways')}</Caption>
              )
            : setup.departments.length > 0 && <Caption>{t('drivers.ownerInDepartment')}</Caption>}
          {/* A department's untick is stored as a refusal, so the line holds only while all are ticked. */}
          {base?.[RIGHT] === true && setup.departments.every(({ id }) => ticks[id]) && (
            <Text size="sm">{t('drivers.everybody')}</Text>
          )}
          <DepartmentTicks setup={setup} ticks={ticks} onChange={drive.set} />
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
        </Stack>
      </SettingsSection>
      {arranging && (
        <SettingsSection
          title={t('drivers.arrangeTitle')}
          split
          // Open too after a save, which drew the form anew: what was just ticked is read back.
          fold={{ line: lineOf(arrange.names), opens: outcome !== null }}
        >
          <Stack gap="sm">
            <Caption>{t('drivers.arrangeHint')}</Caption>
            <DepartmentTicks
              setup={setup}
              ticks={arrange.ticks}
              onChange={arrange.set}
              lacking={({ permissions }) =>
                gives(permissions, base, SEES) ? undefined : t('drivers.arrangeNeedsView')
              }
            />
          </Stack>
        </SettingsSection>
      )}
    </Box>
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
          arranging={page.shop !== undefined}
          onSave={(setup) => save(setup, doc.version)}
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
