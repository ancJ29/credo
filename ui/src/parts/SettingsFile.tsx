import { settingsFileName, settingsFileOf, type TenantConfig } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { SettingsSection } from '../components/atoms/SettingsSection';
import { CopyText } from '../components/molecules/CopyText';
import { saveAs } from '../saveAs';
import classes from './settings.module.css';

/** A client's stored settings as a JSON file, to download or to copy, named for the client's code. */
export function SettingsFile({ config, code }: { config: TenantConfig; code: string }) {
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
