import { type PermissionId, type PermissionLayer } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { RightsBox, RightsKey } from '../components/organisms/RightsBox';
import { NEEDS, PERMISSION_LABEL, rightsBoxes } from '../permissionLabels';
import { differs as differsFrom, type Parent, pressed, shownOf } from '../rightsParent';

type Props = {
  layer: PermissionLayer;
  onChange: (layer: PermissionLayer) => void;
  /** Who is edited. A department ticks what it allows and has no level above. A position's level above is its departments, a person's their department and position: `parent` gives what that level gives each right. */
  kind: 'department' | 'position' | 'person';
  parent?: (id: PermissionId) => Parent;
  /** Names the boxes' group where several editors stand on a page. */
  label: string;
  /** The ticks are drawn disabled (a phone's tab until the record edits). */
  reading?: boolean;
};

const withValue = (layer: PermissionLayer, id: PermissionId, value: boolean | undefined) => {
  const { [id]: _was, ...rest } = layer;
  return value === undefined ? rest : { ...rest, [id]: value };
};

/** The catalogue, in its order, as a box a feature of ticks: the one editor a department, a position and a person all use. A tick shows what the right comes to here, an orange dot where this level sets it differently from the level above. */
export function PermissionEditor({ layer, onChange, kind, parent, label, reading }: Props) {
  const { t } = useTranslation();
  const above = kind === 'department' ? undefined : parent;
  const given = (id: PermissionId) => shownOf(layer[id], above?.(id));
  /** A line under a permission that is granted while the one it needs is refused. */
  const needs = (id: PermissionId) => {
    const need = NEEDS[id];
    if (need === null || given(id) !== true || given(need) !== false) return undefined;
    return t('permissions.needs', { what: t(PERMISSION_LABEL[need]) });
  };
  const differs = t(
    kind === 'person' ? 'permissions.differsPerson' : 'permissions.differsDepartment',
  );
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      {kind !== 'department' && (
        <RightsKey
          depends={kind === 'position' ? t('permissions.dependsDepartment') : undefined}
          differs={differs}
        />
      )}
      {rightsBoxes(t).map((box) => (
        <RightsBox
          key={box.area}
          box={box}
          shown={given}
          dotted={(id) => differsFrom(layer[id], above?.(id))}
          reading={reading}
          differs={differs}
          needs={needs}
          onPress={(id) => onChange(withValue(layer, id, pressed(layer[id], above?.(id))))}
        />
      ))}
    </Stack>
  );
}
