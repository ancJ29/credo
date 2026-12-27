import { type PermissionId, type PermissionLayer, resolvePermissions } from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconShieldCheck } from '@tabler/icons-react';
import type { SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { SaveBar } from '../components/organisms/SaveBar';
import { ICON_SIZES, PHONE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { PermissionEditor } from './PermissionEditor';
import { SectionCard } from '../components/organisms/SectionCard';

/** The Permissions tab of a person's page, the root's: every right a tick in its feature's box, an orange dot where the person's own value differs from what their department and position give, and a bar of its own that saves them. On a phone the ticks are disabled until the record edits. */
export function PersonPermissions({
  own,
  below,
  fields,
  count,
  busy,
  onChange,
  onUndo,
  onSave,
  editing,
  againstBase,
  without,
}: {
  own: PermissionLayer;
  /** The layers beneath the person's own: their department's, then their position's. */
  below: readonly PermissionLayer[];
  /** What is changed on the person, the permissions and the profile's boxes: the bar names them all. */
  fields: string[];
  /** Whether the bar says how many: not where an entry stands for several changes. */
  count?: boolean;
  busy: boolean;
  onChange: (layer: PermissionLayer) => void;
  onUndo: () => void;
  onSave: () => void;
  /** While the record is edited a phone's ticks can be pressed. */
  editing?: boolean;
  /** The person holds no department and no position in a company that holds the layer everybody has: that layer is the level above, and the words say so. */
  againstBase?: boolean;
  /** Rights with no tick here (`PermissionEditor`'s). */
  without?: readonly PermissionId[];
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
          // A phone's boxes are folds, each with a line under it: the last one's line ends the section.
          unlined
          icon={<IconShieldCheck size={ICON_SIZES.inline} />}
          title={t('person.permissions')}
        >
          <PermissionEditor
            kind="person"
            againstBase={againstBase}
            label={t('person.permissions')}
            layer={own}
            parent={(id) => given[id]}
            reading={phone && !editing}
            fold={phone}
            without={without}
            onChange={onChange}
          />
        </SectionCard>
        {fields.length > 0 && (
          <SaveBar fields={fields} count={count} problem={null} busy={busy} onUndo={onUndo} />
        )}
      </Stack>
    </form>
  );
}
