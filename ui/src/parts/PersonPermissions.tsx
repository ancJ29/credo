import {
  PERMISSIONS,
  type PermissionLayer,
  resolvePermissions,
  type StaffSetup,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconShieldCheck } from '@tabler/icons-react';
import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SaveBar } from '../components/organisms/SaveBar';
import { PHONE_QUERY, TYPE } from '../design-system/tokens';
import { useMatches } from '../useMatches';

import { PermissionEditor, type Source } from './PermissionEditor';
import { SectionCard } from '../components/organisms/SectionCard';

/** The areas of the catalogue, in its order, an area being the id's prefix. */
const AREAS = [...new Set(PERMISSIONS.map((id) => id.split('.')[0]))];

/** The Permissions tab of a person's page, the root's: each permission under its area, saying where its value comes from, and a bar of its own that saves them. */
export function PersonPermissions({
  own,
  below,
  from,
  changed,
  busy,
  onChange,
  onUndo,
  onSave,
  editing,
}: {
  own: PermissionLayer;
  below: readonly PermissionLayer[];
  from: { department: Source | null; position: Source | null };
  changed: boolean;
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
  const allowedIn = (area: string) => {
    const ids = PERMISSIONS.filter((id) => id.split('.')[0] === area);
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
            {AREAS.map((area) => (
              <SectionCard
                key={area}
                record
                collapsible
                open={editing}
                icon={<IconShieldCheck size={14} />}
                title={t(`permissions.area.${area as 'staff'}`)}
                summary={t('person.allowedOf', allowedIn(area))}
              >
                <PermissionEditor
                  mode="each"
                  label={t('person.permissions')}
                  layer={own}
                  below={below}
                  from={from}
                  area={area}
                  onChange={onChange}
                />
              </SectionCard>
            ))}
          </>
        ) : (
          <SectionCard
            record
            collapsible
            open={editing}
            icon={<IconShieldCheck size={14} />}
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
        {changed && (
          <SaveBar fields={[t('person.permissions')]} problem={null} busy={busy} onUndo={onUndo} />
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
    units: StaffSetup['departments'],
  ): Source | null => {
    const unit = link && units.find((one) => one.id === link.id);
    return unit ? { name: unit.name, layer: unit.permissions } : null;
  };
  return {
    department: of(links.department, setup.departments),
    position: of(links.position, setup.positions),
  };
};
