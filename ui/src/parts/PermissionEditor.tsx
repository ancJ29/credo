import {
  PERMISSIONS,
  type PermissionId,
  type PermissionLayer,
  resolvePermissions,
} from '@credo/shared';
import { Badge, Checkbox, Group, SegmentedControl, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { TONES, TYPE } from '../design-system/tokens';
import { NEEDS, PERMISSION_LABEL } from '../permissionLabels';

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
  /** For `each`: a heading over each area's permissions, the area being the id's prefix. */
  grouped?: boolean;
};

const withValue = (layer: PermissionLayer, id: PermissionId, value: boolean | undefined) => {
  const { [id]: _was, ...rest } = layer;
  return value === undefined ? rest : { ...rest, [id]: value };
};

/** The catalogue, in its order, as a set of choices: the one editor a department, a position and
 * a person all use. */
export function PermissionEditor({ layer, onChange, mode, below, label, from, grouped }: Props) {
  const { t } = useTranslation();
  const inherited = below ? resolvePermissions(below) : null;
  // What a permission comes to here: this layer's choice, else the level above's, and unknown when
  // a position's page cannot say what the department above gives.
  const given = (id: PermissionId) =>
    mode === 'allow' ? layer[id] === true : (layer[id] ?? inherited?.[id]);
  /** A line under a permission that is granted while the one it needs is refused. */
  const needs = (id: PermissionId) => {
    const need = NEEDS[id];
    if (need === undefined || given(id) !== true || given(need) !== false) return undefined;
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
      <Group key={id} justify="space-between" wrap="wrap">
        <div>
          <Text size="sm">{t(PERMISSION_LABEL[id])}</Text>
          {inherited && (
            <Text size="xs" c="dimmed">
              {from
                ? `${t((layer[id] ?? inherited[id]) ? 'permissions.allowed' : 'permissions.refused')} · ${source(id)}`
                : `${t('permissions.inherit')}: ${t(inherited[id] ? 'permissions.allowed' : 'permissions.refused')}`}
            </Text>
          )}
          {needs(id) !== undefined && (
            <Text size="xs" c={TONES.warning}>
              {needs(id)}
            </Text>
          )}
        </div>
        <Group gap="xs">
          {layer[id] !== undefined && <Badge variant="light">{t('permissions.custom')}</Badge>}
          <SegmentedControl
            size="xs"
            aria-label={`${label}: ${t(PERMISSION_LABEL[id])}`}
            value={layer[id] === undefined ? 'inherit' : layer[id] ? 'allow' : 'refuse'}
            onChange={(value) =>
              onChange(withValue(layer, id, value === 'inherit' ? undefined : value === 'allow'))
            }
            data={[
              { value: 'inherit', label: t('permissions.inherit') },
              { value: 'allow', label: t('permissions.allow') },
              { value: 'refuse', label: t('permissions.refuse') },
            ]}
          />
        </Group>
      </Group>
    );
  const areas = grouped ? [...new Set(PERMISSIONS.map((id) => id.split('.')[0]))] : [];
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      {grouped
        ? areas.map((area) => (
            <Stack key={area} gap="xs">
              <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
                {t(`permissions.area.${area as 'staff'}`)}
              </Text>
              {PERMISSIONS.filter((id) => id.startsWith(`${area}.`)).map(row)}
            </Stack>
          ))
        : PERMISSIONS.map(row)}
    </Stack>
  );
}
