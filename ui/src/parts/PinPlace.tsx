import { type Language, type Pin, type Point, pointOf, samePlace } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconMapPin, IconPencil } from '@tabler/icons-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Caption } from '../components/atoms/Caption';
import { IconAction } from '../components/atoms/IconAction';
import { MapLink } from '../components/atoms/MapLink';
import { ICON_SIZES } from '../design-system/tokens';
import type { PinOn } from '../pin';
import { ownMapOf } from './OrderParts';
import { PinWindow } from './PinWindow';

/** An address for a point that has no words: its two numbers, to about a metre. */
const numbersOf = ({ lat, lng }: Point) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

/**
 * The line under an address box: "Ghim trên bản đồ", or, once a place is chosen, "Đã ghim vị trí" with the way to see it
 * and its pencil. Nothing where there is no map to pin on (`pinOn`). The place stands whatever the address says. Taken
 * beside an empty box, the address is written for it (`onAddress`) in the same press, the point's two numbers, so that it
 * is never empty after a choice; the map's words replace them as they come, only while the box holds those numbers and
 * the pin is that point. What was written so is the app's while it stands letter for letter: another place chosen writes
 * it anew, as beside an empty box. One letter changed makes it the person's, as is any text the row did not write itself
 * (the row drawn anew forgets). Beside a saved pin (`saved`) whose address is changed, one line says the pin stays. A pin left
 * with no address is said by the form's address box, as its error (`pinAlone`), never here.
 */
export function PinPlace({
  on,
  address,
  pin,
  onPin,
  onAddress,
  saved,
  onWindow,
  noMap,
  under,
}: {
  on: PinOn | undefined;
  address: string;
  pin: Pin | undefined;
  onPin: (pin: Pin | undefined) => void;
  onAddress: (address: string) => void;
  /** The pin as the record holds it; none on a record not saved yet. */
  saved?: Pin | undefined;
  /** Told as the map's window opens and closes: a window this stands in is held meanwhile, so that Escape shuts the
   * map alone. */
  onWindow?: ((open: boolean) => void) | undefined;
  /** The window's words for a map that cannot be drawn, where not its own. */
  noMap?: string | undefined;
  /** The caller's own line about the pin, under its row and before the one that says the pin stays; drawn where there is
   * no map to pin on too. */
  under?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  // said as the window stands, so that one taken away with its line leaves nothing held
  useEffect(() => {
    if (!open) return;
    onWindow?.(true);
    return () => onWindow?.(false);
  }, [open, onWindow]);
  const text = address.trim();
  const point = pin && pointOf(pin);
  /** The form as it stands when an answer comes; none once the line is taken away. */
  const now = useRef<{
    address: string;
    point: Point | undefined;
    onAddress: typeof onAddress;
  }>(null);
  useEffect(() => {
    now.current = { address, point, onAddress };
  });
  /** What this row wrote in the box and the place it wrote it for; forgotten once the box holds anything else. */
  const written = useRef<{ text: string; point: Point }>(undefined);
  useEffect(() => {
    if (address !== written.current?.text) written.current = undefined;
  }, [address]);
  useEffect(
    () => () => {
      now.current = null;
    },
    [],
  );
  if (!on) return under;

  const fill = async (taken: Point, numbers: string) => {
    written.current = { text: numbers, point: taken };
    onAddress(numbers);
    const words = await on.words?.(taken, i18n.language as Language);
    const held = now.current;
    // typed over, another place chosen or the line gone meanwhile: the answer changes nothing
    if (!words || held?.address !== numbers || written.current?.text !== numbers) return;
    if (held.point?.lat !== taken.lat || held.point.lng !== taken.lng) return;
    written.current = { text: words, point: taken };
    held.onAddress(words);
  };
  const keep = (next: Point | undefined) => {
    const ours = written.current?.text === address ? written.current.point : undefined;
    // the box is written for a new place where it is empty, or holds what was written for another
    const anew =
      next !== undefined &&
      (text === '' || (ours !== undefined && (ours.lat !== next.lat || ours.lng !== next.lng)));
    onPin(next && { ...next, address: anew ? numbersOf(next) : text });
    setOpen(false);
    // after the pin, so that a form holding both in one object keeps both
    if (anew) void fill(next, numbersOf(next));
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
            {/* one text size in the row, and the pin's icon on the link alone */}
            <Text>{t('pin.pinned')}</Text>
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
        {under}
        {stays && <Caption>{t('pin.moved')}</Caption>}
      </Stack>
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
