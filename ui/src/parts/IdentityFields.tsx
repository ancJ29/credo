import { MAX_DESCRIPTION, MAX_FORMATTED_NAME, NAME_MAX } from '@credo/shared';
import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { BrandName } from '../components/atoms/BrandName';
import { Fold } from '../components/atoms/Fold';
import { TYPE } from '../design-system/tokens';
import { ChangedField } from './ChangedField';

/** The fields of the Identity block: the company name, the name with formatting typed as HTML with its hint and a preview of it as the company draws it, and the short description for the sign-in card; each is told what was typed, and each that differs from what is saved carries the mark "Edited". */
export function IdentityFields({
  name,
  formattedName,
  description,
  changed = {},
  foldOpen = false,
  onChange,
}: {
  name: string;
  formattedName: string;
  description: string;
  /** The fields that differ from what is saved. */
  changed?: { name?: boolean; formattedName?: boolean; description?: boolean };
  /** Where the mock draws the formatted-name fold already open, as the walk opens it before typing there. */
  foldOpen?: boolean;
  onChange: (field: 'name' | 'formattedName' | 'description', value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      <ChangedField changed={!!changed.name}>
        <TextInput
          label={t('settings.name')}
          maxLength={NAME_MAX}
          required
          value={name}
          onChange={(event) => onChange('name', event.currentTarget.value)}
        />
      </ChangedField>
      <ChangedField changed={!!changed.description}>
        <TextInput
          label={t('settings.description')}
          maxLength={MAX_DESCRIPTION}
          value={description}
          onChange={(event) => onChange('description', event.currentTarget.value)}
        />
      </ChangedField>
      <Fold title={t('settings.formattedNameAdvanced')} startOpen={foldOpen === true} last>
        <Stack gap="xs">
          <ChangedField changed={!!changed.formattedName}>
            <Textarea
              label={t('settings.formattedName')}
              rows={2}
              maxLength={MAX_FORMATTED_NAME}
              value={formattedName}
              onChange={(event) => onChange('formattedName', event.currentTarget.value)}
            />
          </ChangedField>
          <Text {...TYPE.caption}>{t('settings.formattedNamePreview')}</Text>
          <Text {...TYPE.bodyStrong}>
            <BrandName name={name} formatted={formattedName} />
          </Text>
        </Stack>
      </Fold>
    </Stack>
  );
}
