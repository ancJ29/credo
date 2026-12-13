import {
  PERMISSION_AREAS,
  PERMISSIONS,
  type PermissionArea,
  type PermissionId,
  type PermissionLayer,
  permissionsOf,
  resolvePermissions,
} from '@credo/shared';
import { Checkbox, Group, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { DecisionLegend, PermissionChoice } from '../components/atoms/PermissionChoice';
import { Tag } from '../components/atoms/Tag';
import { PHONE_QUERY, TONES, TYPE, WIDE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import classes from './PermissionEditor.module.css';
import {
  BOX_AREAS,
  NEEDS,
  PERMISSION_LABEL,
  RIGHTS_AREAS,
  rightsBoxes,
  rightsTable,
} from '../permissionLabels';
import { RightsBox } from '../components/organisms/RightsBox';
import { RightsTable } from '../components/organisms/RightsTable';

/** One unit a person belongs to, named, with the permissions it gives. */
export type Source = { name: string; layer: PermissionLayer };

type Props = {
  layer: PermissionLayer;
  onChange: (layer: PermissionLayer) => void;
  /** `allow`: a department stores what it allows (the setup page drops an unchecked one when it
   * saves, whatever it was loaded or edited as). `each`: a position or a person may also refuse,
   * and what they leave alone follows the level above. */
  mode: 'allow' | 'each';
  /** The layers beneath this one, to say what leaving a permission alone gives. */
  below?: readonly PermissionLayer[];
  /** Names the controls apart where several editors stand on a page. */
  label: string;
  /** For `each`: the department and the position the layer sits on, so each line says where its
   * value comes from. */
  from?: { department: Source | null; position: Source | null };
  /** A heading over each area's permissions, the area being the id's prefix. */
  grouped?: boolean;
  /** For `each`: only the permissions of this area (the id's prefix), with no heading over them. */
  area?: PermissionArea;
  /** For `each`: only read, each permission its name and its state, with no choice (a phone's tab until the record edits). */
  reading?: boolean;
};

const withValue = (layer: PermissionLayer, id: PermissionId, value: boolean | undefined) => {
  const { [id]: _was, ...rest } = layer;
  return value === undefined ? rest : { ...rest, [id]: value };
};

/** The catalogue, in its order, as a set of choices: the one editor a department, a position and
 * a person all use. */
export function PermissionEditor({
  layer,
  onChange,
  mode,
  below,
  label,
  from,
  grouped,
  area: only,
  reading,
}: Props) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const wide = useMatches(null, WIDE_QUERY);
  const words = {
    follow: t(below ? 'permissions.follow' : 'permissions.followDepartment'),
    allow: t('permissions.allow'),
    refuse: t('permissions.refuse'),
  };
  const inherited = below ? resolvePermissions(below) : null;
  // What a permission comes to here: this layer's choice, else the level above's, and unknown when
  // a position's page cannot say what the department above gives.
  const given = (id: PermissionId) =>
    mode === 'allow' ? layer[id] === true : (layer[id] ?? inherited?.[id]);
  /** A line under a permission that is granted while the one it needs is refused. */
  const needs = (id: PermissionId) => {
    const need = NEEDS[id];
    if (need === null || given(id) !== true || given(need) !== false) return undefined;
    return t('permissions.needs', { what: t(PERMISSION_LABEL[need]) });
  };
  /** Where a permission's value comes from: this person, the position, the department, or no one. */
  const source = (id: PermissionId) => {
    if (layer[id] !== undefined) return t('permissions.fromPerson');
    if (from?.position?.layer[id] !== undefined)
      return t('permissions.fromPosition', { name: from.position.name });
    if (from?.department?.layer[id] !== undefined)
      return t('permissions.fromDepartment', { name: from.department.name });
    return t('permissions.fromNone');
  };
  const row = (id: PermissionId) =>
    mode === 'allow' ? (
      <Checkbox
        key={id}
        label={t(PERMISSION_LABEL[id])}
        checked={layer[id] === true}
        description={needs(id)}
        onChange={(event) => onChange(withValue(layer, id, event.currentTarget.checked))}
      />
    ) : (
      <div key={id} className={wide ? `${classes.row} ${classes.beside}` : classes.row}>
        <div className={classes.label}>
          <Group gap="xs" wrap="wrap">
            <Text size="sm">{t(PERMISSION_LABEL[id])}</Text>
            {layer[id] !== undefined && <Tag>{t('permissions.custom')}</Tag>}
          </Group>
          {inherited &&
            (from ? (
              <Group gap="xs" mt={4}>
                <Tag meaning={(layer[id] ?? inherited[id]) ? 'success' : 'info'}>
                  {t(
                    (layer[id] ?? inherited[id]) ? 'permissions.allowed' : 'permissions.notAllowed',
                  )}
                </Tag>
                <Text {...TYPE.caption}>{source(id)}</Text>
              </Group>
            ) : (
              <Text size="xs" c="dimmed">
                {`${t('permissions.inherit')}: ${t(inherited[id] ? 'permissions.allowed' : 'permissions.refused')}`}
              </Text>
            ))}
          {needs(id) !== undefined && (
            <Text size="xs" c={TONES.warning}>
              {needs(id)}
            </Text>
          )}
        </div>
        {!reading && (
          <div className={classes.control}>
            <PermissionChoice
              label={`${label}: ${t(PERMISSION_LABEL[id])}`}
              value={layer[id] === undefined ? 'follow' : layer[id] ? 'allow' : 'refuse'}
              words={words}
              compact={phone}
              onChange={(value) =>
                onChange(withValue(layer, id, value === 'follow' ? undefined : value === 'allow'))
              }
            />
          </div>
        )}
      </div>
    );
  // The lists above the table, each under its heading: the areas that are not one of the four records.
  // Settings > Staff's form (no `from`) draws the staff's and the customers' rights as a framed box each; a person's tab keeps its lists and its table.
  const boxed = grouped === true && from === undefined;
  const inBox = (one: PermissionArea) => boxed && BOX_AREAS.some(({ area }) => area === one);
  const areas = grouped
    ? PERMISSION_AREAS.filter((one) => !RIGHTS_AREAS.some((r) => r === one) && !inBox(one))
    : [];
  const tableAreas = RIGHTS_AREAS.filter((one) => !inBox(one));
  const driver = 'deliveries.canDeliver';
  return (
    <Stack
      gap="xs"
      role="group"
      aria-label={label}
      className={!grouped && mode === 'allow' ? classes.flat : undefined}
    >
      {(phone || (boxed && wide)) && mode === 'each' && !reading && only === undefined && (
        <DecisionLegend words={words} />
      )}
      {grouped ? (
        <>
          {boxed &&
            rightsBoxes(t).map((box) => (
              <RightsBox
                key={box.area}
                label={label}
                box={box}
                mode={mode}
                layer={layer}
                words={words}
                needs={(id) => needs(id)}
                onChange={(id, value) => onChange(withValue(layer, id, value))}
              />
            ))}
          {areas.map((area) => (
            <Stack key={area} gap="xs">
              <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
                {t(`permissions.area.${area}`)}
              </Text>
              <Stack gap="xs" className={mode === 'allow' ? classes.flat : undefined}>
                {permissionsOf(area).map(row)}
              </Stack>
            </Stack>
          ))}
          <Stack gap="xs">
            <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
              {t('permissions.records')}
            </Text>
            <RightsTable
              label={label}
              mode={mode}
              layer={layer}
              words={words}
              {...rightsTable(t, (id) => given(id) === true, tableAreas)}
              legend={!boxed}
              needs={(id) => needs(id)}
              line={row}
              onChange={(id, value) => onChange(withValue(layer, id, value))}
              said={
                from && inherited
                  ? (id) => ({ allowed: (layer[id] ?? inherited[id]) === true, from: source(id) })
                  : undefined
              }
            />
            {row(driver)}
          </Stack>
        </>
      ) : (
        (only === undefined ? PERMISSIONS : permissionsOf(only)).map(row)
      )}
    </Stack>
  );
}
