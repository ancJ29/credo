import { settingsFileName, settingsFileOf } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { SettingsSection } from '../components/atoms/SettingsSection';
import { CopyText } from '../components/molecules/CopyText';
import type { WholePageProps } from '../groupPage';
import { saveAs } from '../saveAs';
import classes from './settings.module.css';

/** The company's stored settings as a JSON file, to download or to copy: made from what is stored, never from what is typed and unsaved in another group. */
export function SettingsFile({ config, code }: WholePageProps) {
  const { t } = useTranslation();
  const text = settingsFileOf(config, code);
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection
        split
        title={t('settings.file.copyTitle')}
        line={t('settings.file.copyLine')}
      >
        <ActionRow>
          <ActionButton
            meaning="other"
            onClick={() =>
              saveAs(new Blob([text], { type: 'application/json' }), settingsFileName(code))
            }
          >
            {t('settings.file.download')}
          </ActionButton>
          <CopyText
            value={text}
            label={t('settings.file.copy')}
            about={t('settings.file.copyAbout')}
          />
        </ActionRow>
      </SettingsSection>
    </Stack>
  );
}
