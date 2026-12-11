import {
  PERMISSION_AREAS,
  type PermissionArea,
  permissionsOf,
  type PermissionLayer,
  resolvePermissions,
  type StaffSetup,
  type StaffUnit,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconShieldCheck } from '@tabler/icons-react';
import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { DecisionLegend } from '../components/atoms/PermissionChoice';
import { SaveBar } from '../components/organisms/SaveBar';
import { ICON_SIZES, PHONE_QUERY, TYPE } from '../design-system/tokens';
import { useMatches } from '../useMatches';

import { PermissionEditor, type Source } from './PermissionEditor';
import { SectionCard } from '../components/organisms/SectionCard';

/** The Permissions tab of a person's page, the root's: each permission under its area, saying where its value comes from, and a bar of its own that saves them. */
export function PersonPermissions({
  own,
  below,
  from,
  fields,
  busy,
  onChange,
  onUndo,
  onSave,
  editing,
}: {
  own: PermissionLayer;
  below: readonly PermissionLayer[];
  from: { department: Source | null; position: Source | null };
  /** What is changed on the person, the permissions and the profile's boxes: the bar names them all. */
  fields: string[];
  busy: boolean;
  onChange: (layer: PermissionLayer) => void;
  onUndo: () => void;
  onSave: () => void;
  /** While the record is edited, every section is open on a phone. */
  editing?: boolean;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  // How many of an area's permissions the person holds in the end (the layers beneath, then their own), for its folded line.
  const resolved = resolvePermissions([...below, own]);
  const allowedIn = (area: PermissionArea) => {
    const ids = permissionsOf(area);
    return { allowed: ids.filter((id) => resolved[id]).length, total: ids.length };
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSave();
  };
  return (
    <form onSubmit={submit}>
      <Stack gap={phone ? 0 : 'lg'}>
        {phone ? (
          <>
            <Text {...TYPE.caption} pb="xs">
              {t('person.permissionsIntro')}
            </Text>
            {editing && (
              <Stack pb="xs">
                <DecisionLegend
                  words={{
                    follow: t('permissions.follow'),
                    allow: t('permissions.allow'),
                    refuse: t('permissions.refuse'),
                  }}
                />
              </Stack>
            )}
            {PERMISSION_AREAS.map((area) => (
              <SectionCard
                key={area}
                fold
                icon={<IconShieldCheck size={ICON_SIZES.inline} />}
                title={t(`permissions.area.${area}`)}
                line={t('person.allowedOf', allowedIn(area))}
              >
                <PermissionEditor
                  mode="each"
                  label={t('person.permissions')}
                  layer={own}
                  below={below}
                  from={from}
                  area={area}
                  reading={!editing}
                  onChange={onChange}
                />
              </SectionCard>
            ))}
          </>
        ) : (
          <SectionCard
            record
            icon={<IconShieldCheck size={ICON_SIZES.inline} />}
            title={t('person.permissions')}
          >
            <Text {...TYPE.caption}>{t('person.permissionsIntro')}</Text>
            <PermissionEditor
              mode="each"
              label={t('person.permissions')}
              layer={own}
              below={below}
              from={from}
              grouped
              onChange={onChange}
            />
          </SectionCard>
        )}
        {fields.length > 0 && (
          <SaveBar fields={fields} problem={null} busy={busy} onUndo={onUndo} />
        )}
      </Stack>
    </form>
  );
}

/** The units a person belongs to as the editor names them: the department and the position, each with its name and what it gives, or none. */
export const sourcesOf = (
  setup: StaffSetup,
  links: {
    department: { id: string; name: string } | null;
    position: { id: string; name: string } | null;
  },
) => {
  const of = (
    link: { id: string; name: string } | null,
    units: readonly StaffUnit[],
  ): Source | null => {
    const unit = link && units.find((one) => one.id === link.id);
    return unit ? { name: unit.name, layer: unit.permissions } : null;
  };
  return {
    department: of(links.department, setup.departments),
    position: of(links.position, setup.positions),
  };
};
