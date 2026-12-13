import { type PermissionLayer, resolvePermissions } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconShieldCheck } from '@tabler/icons-react';
import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SaveBar } from '../components/organisms/SaveBar';
import { ICON_SIZES, PHONE_QUERY, TYPE } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { PermissionEditor } from './PermissionEditor';
import { SectionCard } from '../components/organisms/SectionCard';

/** The Permissions tab of a person's page, the root's: every right a tick in its feature's box, an orange dot where the person's own value differs from what their department and position give, and a bar of its own that saves them. On a phone the ticks are disabled until the record edits. */
export function PersonPermissions({
  own,
  below,
  fields,
  busy,
  onChange,
  onUndo,
  onSave,
  editing,
  againstBase,
}: {
  own: PermissionLayer;
  /** The layers beneath the person's own: their department's, then their position's. */
  below: readonly PermissionLayer[];
  /** What is changed on the person, the permissions and the profile's boxes: the bar names them all. */
  fields: string[];
  busy: boolean;
  onChange: (layer: PermissionLayer) => void;
  onUndo: () => void;
  onSave: () => void;
  /** While the record is edited a phone's ticks can be pressed. */
  editing?: boolean;
  /** The person holds no department and no position in a company that holds the layer everybody has: that layer is the level above, and the words say so. */
  againstBase?: boolean;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const given = resolvePermissions(below);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSave();
  };
  return (
    <form onSubmit={submit}>
      <Stack gap={phone ? 0 : 'lg'}>
        <SectionCard
          record
          icon={<IconShieldCheck size={ICON_SIZES.inline} />}
          title={t('person.permissions')}
        >
          <Text {...TYPE.caption}>
            {t(againstBase ? 'person.permissionsIntroBase' : 'person.permissionsIntro')}
          </Text>
          <PermissionEditor
            kind="person"
            againstBase={againstBase}
            label={t('person.permissions')}
            layer={own}
            parent={(id) => given[id]}
            reading={phone && !editing}
            onChange={onChange}
          />
        </SectionCard>
        {fields.length > 0 && (
          <SaveBar fields={fields} problem={null} busy={busy} onUndo={onUndo} />
        )}
      </Stack>
    </form>
  );
}
