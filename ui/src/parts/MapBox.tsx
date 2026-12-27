import { mapUrlIsValid } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { IconMapPin, IconPlus } from '@tabler/icons-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES } from '../design-system/tokens';

/** The box a place's Google Maps link is pasted in, behind a small button with a plus and the box's name until a link is there or the button is pressed (the focus then goes to the box): empty is none, a link that is not Google Maps' is refused under the box once a save was tried, and so is a link typed beside no address (`alone`, `linkAlone`), which would not be kept. */
export function MapBox({
  value,
  onChange,
  tried,
  alone = false,
  shown,
}: {
  value: string;
  onChange: (value: string) => void;
  /** A save was tried: a link that is not Google Maps' says so. */
  tried: boolean;
  /** The address it goes with is empty, so the link typed would be dropped. */
  alone?: boolean;
  /** The box is always drawn, with this visible label and placeholder, and never behind that button. None: as before. */
  shown?: { label: string; placeholder: string };
}) {
  const { t } = useTranslation();
  const [pressed, setPressed] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  if (shown === undefined && !pressed && value === '')
    return (
      <ActionButton
        meaning="quiet"
        icon={<IconPlus size={ICON_SIZES.button} aria-hidden />}
        onClick={() => {
          setPressed(true);
          window.setTimeout(() => box.current?.focus(), 0);
        }}
      >
        {t('places.addLink')}
      </ActionButton>
    );
  return (
    <TextInput
      ref={box}
      {...(shown ?? { label: t('places.link') })}
      inputMode="url"
      autoComplete="off"
      leftSection={<IconMapPin size={ICON_SIZES.field} />}
      value={value}
      error={
        !tried
          ? undefined
          : !mapUrlTyped(value)
            ? t('places.invalid')
            : alone
              ? t('places.needsAddress')
              : undefined
      }
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}

/** Whether a map link typed is fit to save: none, or a Google Maps link. */
export const mapUrlTyped = (value: string) => value.trim() === '' || mapUrlIsValid(value.trim());

/** A link typed now beside an empty address. The link already saved is not: emptying its address takes it along. */
export const linkAlone = (address: string, url: string, saved = '') =>
  address.trim() === '' && url.trim() !== '' && url.trim() !== saved.trim();
