import {
  MAX_DESCRIPTION,
  MAX_FORMATTED_NAME,
  SETTINGS_FILE_MAX_BYTES,
  settingsFileName,
  settingsFileOf,
  type Language,
  type SettingsFileProblem,
  type SettingsFileRead,
  type TenantConfig,
} from '@credo/shared';
import { Box, FileInput, Stack } from '@mantine/core';
import { IconDeviceDesktop } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { Placeholder } from '../components/atoms/Placeholder';
import { SettingsSection } from '../components/atoms/SettingsSection';
import { CopyText } from '../components/molecules/CopyText';
import { DataTable } from '../components/molecules/DataTable';
import { FormMessage } from '../components/molecules/FormMessage';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { paletteOfColour } from '../design-system/palettes';
import { ICON_SIZES } from '../design-system/tokens';
import { LANGUAGE_NAMES } from '../i18n';
import { saveAs } from '../saveAs';
import { FIELD_WORDS, sameValue } from '../settingsGroups';
import classes from './settings.module.css';

/** What a chosen file came to: a file read (its company's code and the nine settings), or the problems that refuse it, among them one of its own, a file over the bound that was never read. */
export type ChosenRead =
  | Extract<SettingsFileRead, { kind: 'read' }>
  | { kind: 'refused'; problems: (SettingsFileProblem | { kind: 'tooBig' })[] };

/** The word of what a value must be, for each setting, and the most it may hold where there is a most. */
const RULES = {
  name: { word: 'settings.file.empty' },
  colour: { word: 'settings.file.colour' },
  whiteHeader: { word: 'settings.file.switch' },
  whiteMenu: { word: 'settings.file.switch' },
  menuIcons: { word: 'settings.file.switch' },
  languages: { word: 'settings.file.languages' },
  defaultLanguage: { word: 'settings.file.language' },
  formattedName: { word: 'settings.file.tooLong', max: MAX_FORMATTED_NAME },
  description: { word: 'settings.file.tooLong', max: MAX_DESCRIPTION },
} as const satisfies Record<keyof TenantConfig, { word: `settings.file.${string}`; max?: number }>;
type RuleWord = (typeof RULES)[keyof typeof RULES]['word'] | 'settings.file.text';

/** One problem as a line of words, naming its setting. */
function problemLine(t: TFunction, problem: SettingsFileProblem | { kind: 'tooBig' }): string {
  switch (problem.kind) {
    case 'tooBig':
      return t('settings.file.tooBig', { max: SETTINGS_FILE_MAX_BYTES / 1024 });
    case 'not-json':
      return t('settings.file.notJson');
    case 'not-settings':
      return t('settings.file.notSettings');
    case 'version':
      return t('settings.file.version', { version: problem.version });
    case 'unknown':
      return t('settings.file.unknown', { key: problem.key });
    case 'missing':
      return t('settings.file.missing', { setting: t(FIELD_WORDS[problem.setting]) });
    case 'invalid': {
      const rule: { word: RuleWord; max?: number } = problem.notText
        ? { word: 'settings.file.text' }
        : RULES[problem.setting];
      return t(rule.word, { setting: t(FIELD_WORDS[problem.setting]), max: rule.max });
    }
  }
}

/** A setting's value in words: a text as it is (an empty one as its placeholder), a colour by its palette's name and its code, a switch Yes or No, the languages by name. */
function valueWords(t: TFunction, setting: keyof TenantConfig, config: TenantConfig): ReactNode {
  const value = config[setting];
  if (setting === 'colour') {
    const palette = paletteOfColour(config.colour);
    return palette ? `${t(`settings.palettes.${palette.name}`)} (${config.colour})` : config.colour;
  }
  if (setting === 'languages') return config.languages.map((one) => LANGUAGE_NAMES[one]).join(', ');
  if (setting === 'defaultLanguage') return LANGUAGE_NAMES[value as Language];
  if (typeof value === 'boolean') return t(value ? 'lists.yes' : 'lists.no');
  return value === '' ? (
    <Placeholder inline>{t('settings.file.blank')}</Placeholder>
  ) : (
    String(value)
  );
}

/** The settings a file would change in these, in the settings' own order: those whose value differs. */
export function changedSettings(config: TenantConfig, file: TenantConfig): (keyof TenantConfig)[] {
  return (Object.keys(FIELD_WORDS) as (keyof TenantConfig)[]).filter(
    (setting) => !sameValue(config[setting], file[setting]),
  );
}

/** What a file read would change in these settings: a line when nothing, else the settings that differ, now beside the file's, with a warning first when the file came from another company. */
function Changes({
  read,
  config,
  code,
}: {
  read: ChosenRead & { kind: 'read' };
  config: TenantConfig;
  code: string;
}) {
  const { t } = useTranslation();
  const changed = changedSettings(config, read.settings);
  return (
    <Stack gap="md">
      {read.company !== code && (
        <FormMessage kind="warning">
          {t('settings.file.otherCompany', { company: read.company })}
        </FormMessage>
      )}
      {changed.length === 0 ? (
        <FormMessage kind="info">{t('settings.file.same')}</FormMessage>
      ) : (
        <DataTable
          columns={[
            { heading: t('settings.file.colSetting') },
            { heading: t('settings.file.colNow') },
            { heading: t('settings.file.colFile') },
          ]}
          rows={changed.map((setting) => ({
            key: setting,
            cells: [
              t(FIELD_WORDS[setting]),
              valueWords(t, setting, config),
              valueWords(t, setting, read.settings),
            ],
          }))}
        />
      )}
    </Stack>
  );
}

/** A client's stored settings as a JSON file, to download or to copy, named for the client's code; and, from a PC's width, a file chosen to read: what is wrong with it, or what it would change. The form holds the file and its read. */
export function SettingsFile({
  config,
  code,
  read,
  onChoose,
}: {
  config: TenantConfig;
  code: string;
  read: ChosenRead | null;
  onChoose: (file: File | null) => void;
}) {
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
      <SettingsSection
        split
        title={t('settings.file.importTitle')}
        line={t('settings.file.importLine')}
      >
        <Stack gap="md">
          <Box visibleFrom="lg" data-testid="settings-file-field">
            <FileInput
              accept=".json,application/json"
              clearable
              label={t('settings.file.field')}
              fileInputProps={{ 'aria-label': t('settings.file.field') }}
              placeholder={t('import.pickFile')}
              onChange={onChoose}
            />
          </Box>
          <Box hiddenFrom="lg" data-testid="settings-file-note">
            <NoteBlock icon={<IconDeviceDesktop size={ICON_SIZES.bar} />}>
              {t('settings.file.pcOnly')}
            </NoteBlock>
          </Box>
          {read?.kind === 'refused' && (
            <FormMessage kind="error" title={t('settings.file.problems')}>
              <Stack gap={0}>
                {read.problems.map((problem, at) => (
                  <span key={at}>{problemLine(t, problem)}</span>
                ))}
              </Stack>
            </FormMessage>
          )}
          {read?.kind === 'read' && <Changes read={read} config={config} code={code} />}
        </Stack>
      </SettingsSection>
    </Stack>
  );
}
