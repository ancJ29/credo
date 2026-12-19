import { mapUrlIsValid } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { IconMapPin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES } from '../design-system/tokens';

/** The box a place's Google Maps link is pasted in: empty is none, a link that is not Google Maps' is refused under the box once a save was tried. */
export function MapBox({
  value,
  onChange,
  tried,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  /** A save was tried: a link that is not Google Maps' says so. */
  tried: boolean;
  /** The box's accessible name where its field has no label of its own. */
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <TextInput
      {...(label === undefined ? { label: t('places.link') } : { 'aria-label': label })}
      inputMode="url"
      autoComplete="off"
      leftSection={<IconMapPin size={ICON_SIZES.field} />}
      value={value}
      error={tried && !mapUrlTyped(value) ? t('places.invalid') : undefined}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}

/** Whether a map link typed is fit to save: none, or a Google Maps link. */
export const mapUrlTyped = (value: string) => value.trim() === '' || mapUrlIsValid(value.trim());
