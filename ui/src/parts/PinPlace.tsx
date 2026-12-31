import { type Language, type Pin, type Point, pointOf, samePlace } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconMapPin, IconPencil } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Caption } from '../components/atoms/Caption';
import { IconAction } from '../components/atoms/IconAction';
import { MapLink } from '../components/atoms/MapLink';
import { FormMessage } from '../components/molecules/FormMessage';
import { ICON_SIZES } from '../design-system/tokens';
import type { PinOn } from '../pin';
import { ownMapOf } from './OrderParts';
import { PinWindow } from './PinWindow';

/** An address for a point that has no words: its two numbers, to about a metre. */
const numbersOf = ({ lat, lng }: Point) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

/**
 * The line under an address box: "Ghim trên bản đồ", or, once a place is chosen, "Đã ghim vị trí" with the way to see it
 * and its pencil. Nothing where there is no map to pin on (`pinOn`). The place stands whatever the address says. Taken
 * beside an empty box, the address is written for it (`onAddress`): the map's words for the point, else its two numbers;
 * an answer that comes after anything was typed, or after the place was changed, is dropped. Beside a saved pin
 * (`saved`) whose address is changed, one line says the pin stays. A place left with no address says so once `tried`.
 */
export function PinPlace({
  on,
  address,
  pin,
  onPin,
  onAddress,
  saved,
  tried = false,
  onWindow,
  noMap,
}: {
  on: PinOn | undefined;
  address: string;
  pin: Pin | undefined;
  onPin: (pin: Pin | undefined) => void;
  onAddress: (address: string) => void;
  /** The pin as the record holds it; none on a record not saved yet. */
  saved?: Pin | undefined;
  /** A save was tried, or is held: a pin with no address says why. */
  tried?: boolean;
  /** Told as the map's window opens and closes: a window this stands in is held meanwhile, so that Escape shuts the
   * map alone. */
  onWindow?: ((open: boolean) => void) | undefined;
  /** The window's words for a map that cannot be drawn, where not its own. */
  noMap?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  /** The words for the pin are on their way: nothing is said to be missing meanwhile. */
  const [waiting, setWaiting] = useState(false);
  // said as the window stands, so that one taken away with its line leaves nothing held
  useEffect(() => {
    if (!open) return;
    onWindow?.(true);
    return () => onWindow?.(false);
  }, [open, onWindow]);
  const text = address.trim();
  const point = pin && pointOf(pin);
  if (waiting && text !== '') setWaiting(false);
  /** The lookup whose answer is still wanted. */
  const wanted = useRef<object | null>(null);
  /** The form as it stands when an answer comes. */
  const now = useRef({ point, onAddress });
  useEffect(() => {
    now.current = { point, onAddress };
    if (text !== '') wanted.current = null;
  });
  useEffect(
    () => () => {
      wanted.current = null;
    },
    [],
  );
  if (!on) return null;

  const fill = async (taken: Point) => {
    const mine = {};
    wanted.current = mine;
    setWaiting(true);
    const words = await on.words?.(taken, i18n.language as Language);
    if (wanted.current !== mine) return;
    setWaiting(false);
    const held = now.current.point;
    // taken back meanwhile: a form's undo
    if (held?.lat !== taken.lat || held.lng !== taken.lng) return;
    now.current.onAddress(words ?? numbersOf(taken));
  };
  const keep = (next: Point | undefined) => {
    wanted.current = null;
    setWaiting(false);
    onPin(next && { ...next, address: text });
    setOpen(false);
    if (next && text === '') void fill(next);
  };
  const stays =
    saved !== undefined &&
    point !== undefined &&
    point.lat === saved.lat &&
    point.lng === saved.lng &&
    text !== '' &&
    !samePlace(saved, { address: text });
  return (
    <>
      <Stack gap={0} align="flex-start">
        {point ? (
          <Group gap="xs">
            <Group gap={6} wrap="nowrap">
              <IconMapPin size={ICON_SIZES.inline} aria-hidden />
              <Text size="sm">{t('pin.pinned')}</Text>
            </Group>
            <MapLink url={ownMapOf({ address: text, ...point })} />
            <IconAction
              label={t('pin.change')}
              icon={<IconPencil size={ICON_SIZES.button} aria-hidden />}
              onClick={() => setOpen(true)}
            />
          </Group>
        ) : (
          <ActionButton
            meaning="quiet"
            icon={<IconMapPin size={ICON_SIZES.button} aria-hidden />}
            onClick={() => setOpen(true)}
          >
            {t('pin.press')}
          </ActionButton>
        )}
        {stays && <Caption>{t('pin.moved')}</Caption>}
      </Stack>
      {tried && point && text === '' && !waiting && (
        <FormMessage kind="error">{t('pin.needsAddress')}</FormMessage>
      )}
      {open && (
        <PinWindow
          on={on}
          address={text}
          noMap={noMap}
          pin={point}
          onDone={keep}
          onRemove={() => keep(undefined)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
