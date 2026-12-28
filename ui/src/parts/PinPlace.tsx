import { type Pin, pinnedAt, type Point } from '@credo/shared';
import { Group, Text } from '@mantine/core';
import { IconMapPin, IconPencil } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { ICON_SIZES } from '../design-system/tokens';
import type { PinOn } from '../pin';
import { PinWindow } from './PinWindow';

/**
 * The line under an address box: "Ghim trên bản đồ", or, once the address now typed is the one a point was confirmed
 * for, "Đã ghim vị trí" with its pencil. Nothing where there is no map to pin on (`pinOn`) or no address. A changed
 * address is not pinned; the old text typed back finds its point again.
 */
export function PinPlace({
  on,
  address,
  pin,
  onPin,
  onWindow,
  noMap,
}: {
  on: PinOn | undefined;
  address: string;
  pin: Pin | undefined;
  onPin: (pin: Pin | undefined) => void;
  /** Told as the map's window opens and closes: a window this stands in is held meanwhile, so that Escape shuts the
   * map alone. */
  onWindow?: ((open: boolean) => void) | undefined;
  /** The window's words for a map that cannot be drawn, where not its own. */
  noMap?: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // said as the window stands, so that one taken away with its line leaves nothing held
  useEffect(() => {
    if (!open) return;
    onWindow?.(true);
    return () => onWindow?.(false);
  }, [open, onWindow]);
  const text = address.trim();
  if (!on || text === '') return null;
  const point = pinnedAt(pin, text);
  const keep = (next: Point | undefined) => {
    onPin(next && { ...next, address: text });
    setOpen(false);
  };
  return (
    <>
      {point ? (
        <Group gap="xs" wrap="nowrap">
          <IconMapPin size={ICON_SIZES.inline} aria-hidden />
          <Text size="sm">{t('pin.pinned')}</Text>
          <IconAction
            label={t('pin.change')}
            icon={<IconPencil size={ICON_SIZES.button} aria-hidden />}
            onClick={() => setOpen(true)}
          />
        </Group>
      ) : (
        <div>
          <ActionButton
            meaning="quiet"
            icon={<IconMapPin size={ICON_SIZES.button} aria-hidden />}
            onClick={() => setOpen(true)}
          >
            {t('pin.press')}
          </ActionButton>
        </div>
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
