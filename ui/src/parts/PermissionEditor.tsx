import { type PermissionId, type PermissionLayer } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { RightsBox, RightsKey } from '../components/organisms/RightsBox';
import { NEEDS, rightsBoxes } from '../permissionLabels';
import { differs as differsFrom, type Parent, pressed, pressedAll, shownOf } from '../rightsParent';

type Props = {
  layer: PermissionLayer;
  onChange: (layer: PermissionLayer) => void;
  /** Who is edited. A department ticks what it allows and has no level above, unless the company holds the layer everybody has: then `parent` gives that. A position's level above is its departments, a person's their department and position: `parent` gives what that level gives each right. */
  kind: 'department' | 'position' | 'person';
  parent?: (id: PermissionId) => Parent;
  /** The level above is the company's layer everybody has, and the dot says so in those words. */
  againstBase?: boolean;
  /** Names the boxes' group where several editors stand on a page. */
  label: string;
  /** The ticks are drawn disabled (a phone's tab until the record edits). */
  reading?: boolean;
  /** Each box is a closed fold on a phone (a person's tab while read). */
  fold?: boolean;
  /** Rights with no tick here, because the company has nothing they act on: the layer keeps what it holds of them. */
  without?: readonly PermissionId[];
};

const NO_PLACE: readonly PermissionId[] = ['deliveries.canArrange'];
const NONE: readonly PermissionId[] = [];

/** The rights a company has nothing to act on: with no shop's place no day is arranged. */
export const withoutRights = (company: { shop?: unknown }) =>
  company.shop === undefined ? NO_PLACE : NONE;

const withValue = (layer: PermissionLayer, id: PermissionId, value: boolean | undefined) => {
  const { [id]: _was, ...rest } = layer;
  return value === undefined ? rest : { ...rest, [id]: value };
};

/** The catalogue, in its order, as a box a feature of ticks: the one editor a department, a position and a person all use. A tick shows what the right comes to here, an orange dot where this level sets it differently from the level above. */
export function PermissionEditor({
  layer,
  onChange,
  kind,
  parent,
  againstBase,
  label,
  reading,
  fold,
  without,
}: Props) {
  const { t } = useTranslation();
  const above = parent;
  const given = (id: PermissionId) => shownOf(layer[id], above?.(id));
  const drawn = ({ id }: { id: PermissionId }) => !without?.includes(id);
  const boxes = rightsBoxes(t).map((box) => ({
    ...box,
    first: box.first.filter(drawn),
    second: box.second.filter(drawn),
  }));
  /** What a permission that is granted while the one it needs is refused misses, by the box's own word; from another box, with that box's name. */
  const needs = (id: PermissionId) => {
    const need = NEEDS[id];
    if (need === null || given(id) !== true || given(need) !== false) return undefined;
    const from = boxes.find((box) => [...box.first, ...box.second].some((one) => one.id === need))!;
    const { short } = [...from.first, ...from.second].find((one) => one.id === need)!;
    return from.area === id.split('.')[0]
      ? `“${short}”`
      : t('permissions.needOf', { what: short, area: from.title });
  };
  const differs = t(
    againstBase
      ? 'permissions.differsBase'
      : kind === 'person'
        ? 'permissions.differsPerson'
        : 'permissions.differsDepartment',
  );
  // The key says only the marks the boxes can wear: the dot once a right has one, the dash on a position.
  const marked = boxes.some((box) =>
    [...box.first, ...box.second].some(({ id }) => differsFrom(layer[id], above?.(id))),
  );
  const depends =
    kind === 'position' && !againstBase ? t('permissions.dependsDepartment') : undefined;
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      {(kind !== 'department' || above) && (marked || depends !== undefined) && (
        <RightsKey depends={depends} differs={marked ? differs : undefined} />
      )}
      {boxes.map((box) => (
        <RightsBox
          key={box.area}
          box={box}
          shown={given}
          dotted={(id) => differsFrom(layer[id], above?.(id))}
          reading={reading}
          fold={fold}
          differs={differs}
          needs={needs}
          all={t('permissions.all', { area: box.title })}
          onPressAll={() =>
            onChange(
              pressedAll(
                layer,
                [...box.first, ...box.second].map(({ id }) => id),
                (id) => above?.(id),
              ),
            )
          }
          onPress={(id) => onChange(withValue(layer, id, pressed(layer[id], above?.(id))))}
        />
      ))}
    </Stack>
  );
}
