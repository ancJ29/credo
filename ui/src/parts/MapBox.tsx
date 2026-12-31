import { mapUrlIsValid, type Pin, type Point } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { IconMapPin, IconPlus } from '@tabler/icons-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES } from '../design-system/tokens';
import { linkOfNumbers, pointInLink } from '../linkPoint';
import type { PinOn } from '../pin';

/** The pin beside the address a link goes with. */
type Pins = {
  /** None where the company pins nothing: a link then sets no pin. */
  on: PinOn | undefined;
  address: string;
  pin: Pin | undefined;
  onPin: (pin: Pin | undefined) => void;
};

/** The box a place's Google Maps link is pasted in, behind a small button with a plus and the box's name until a link is there or the button is pressed (the focus then goes to the box): empty is none, a link that is not Google Maps' is refused under the box once a save was tried, and so is a link typed beside no address (`alone`, `linkAlone`), which would not be kept. A link typed now that holds its place (`pointInLink`) pins the address typed, or the one typed after it, once, where the company pins (`pins`); two numbers copied off a map become the link to them. Where a place is pinned and no link is there, no button is drawn, and a box always drawn (`shown`) is left out too unless the person has written in it: one emptied under their hands stays. */
export function MapBox({
  value,
  onChange,
  tried,
  alone = false,
  shown,
  pins,
}: {
  value: string;
  onChange: (value: string) => void;
  /** A save was tried: a link that is not Google Maps' says so. */
  tried: boolean;
  /** The address it goes with is empty, so the link typed would be dropped. */
  alone?: boolean;
  /** The box is always drawn, with this visible label and placeholder, and never behind that button. None: as before. */
  shown?: { label: string; placeholder: string };
  pins?: Pins;
}) {
  const { t } = useTranslation();
  const [pressed, setPressed] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  /** The person has written in the box: a link saved before moves no pin. */
  const [written, setWritten] = useState(false);
  /** The point this box last pinned. */
  const put = useRef<Point>(undefined);
  /** The link last taken: the address changing after it moves no pin. */
  const taken = useRef<string>(undefined);
  /** A link typed beside no address yet, with the pin as it stood then. */
  const waiting = useRef<{ link: string; pin: Pin | undefined }>(undefined);
  // after the draw, never in the box's own change: a form that holds both in one object would lose one of them
  const follow = useEffectEvent(() => {
    if (!written || !pins?.on) return;
    const point = pointInLink(value);
    const address = pins.address.trim();
    if (point) {
      if (taken.current === value) return;
      if (waiting.current?.link !== value) waiting.current = { link: value, pin: pins.pin };
      if (address === '') return;
      taken.current = value;
      // a place chosen on the map since the link was typed stands
      if (waiting.current.pin !== pins.pin) return;
      put.current = point;
      pins.onPin({ ...point, address });
      return;
    }
    taken.current = undefined;
    if (put.current) {
      // the link this pin came from is gone, and the pin with it, unless it was moved since
      if (pins.pin?.lat === put.current.lat && pins.pin.lng === put.current.lng)
        pins.onPin(undefined);
      put.current = undefined;
    }
  });
  useEffect(() => follow(), [written, value, pins?.address]);
  const write = (next: string) => {
    setWritten(true);
    onChange(next);
  };
  // a place pinned wins over any link, so none is asked beside it; a box the person writes in is never taken from them
  const empty = value === '' && (shown === undefined ? !pressed : !written);
  if (empty && pins?.on && pins.pin) return null;
  if (shown === undefined && !pressed && value === '') {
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
  }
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
      onChange={(event) => {
        const text = event.currentTarget.value;
        // more than one character at once is a paste; numbers typed wait for the box to be left
        write((text.length - value.length > 1 ? linkOfNumbers(text) : undefined) ?? text);
      }}
      onBlur={() => {
        const link = linkOfNumbers(value);
        if (link) write(link);
      }}
    />
  );
}

/** Whether a map link typed is fit to save: none, or a Google Maps link. */
export const mapUrlTyped = (value: string) => value.trim() === '' || mapUrlIsValid(value.trim());

/** A link typed now beside an empty address. The link already saved is not: emptying its address takes it along. */
export const linkAlone = (address: string, url: string, saved = '') =>
  address.trim() === '' && url.trim() !== '' && url.trim() !== saved.trim();
