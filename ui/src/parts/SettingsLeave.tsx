import { Modal, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/molecules/ActionRow';

/** The question when a group with unsaved changes is left: save and switch, discard and switch, or stay. It closes only by its three buttons or the Escape key, which stays. */
export function SettingsLeave({
  group,
  canSave,
  onSave,
  onDiscard,
  onStay,
}: {
  group: string;
  /** False while the group's values cannot be saved, so only discarding or staying are offered. */
  canSave: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onStay: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal
      opened
      onClose={onStay}
      withinPortal={false}
      centered
      closeOnClickOutside={false}
      title={t('settings.leaveTitle')}
    >
      <Stack>
        <Text>{t('settings.leaveText', { group })}</Text>
        <ActionRow>
          <ActionButton meaning="quiet" onClick={onStay}>
            {t('settings.leaveStay')}
          </ActionButton>
          <ActionButton meaning="other" onClick={onDiscard}>
            {t('settings.leaveDiscard')}
          </ActionButton>
          <ActionButton meaning="main" disabled={!canSave} onClick={onSave}>
            {t('settings.leaveSave')}
          </ActionButton>
        </ActionRow>
      </Stack>
    </Modal>
  );
}
