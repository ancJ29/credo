import type { Language, Point } from '@credo/shared';
import { Portal, Stack, Text } from '@mantine/core';
import { IconMapPinFilled } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import type { PinOn } from '../pin';
import classes from './PinWindow.module.css';

/** How close the map stands: at an address found or pinned, at the shop's own place, over the whole country. */
const ZOOM = { door: 16, street: 15, country: 5 };
/** The middle of Vietnam, where the map opens with nothing to go by. */
const COUNTRY: Point = { lat: 16, lng: 106 };
/** A point as it is kept: about ten centimetres. */
const round = (degrees: number) => Number(degrees.toFixed(6));

type Seen = {
  /** The map opened on the address itself: pinned before, or found by the lookup. */
  found: boolean;
  start: Point;
  /** What stands under the pin now. */
  at: Point;
  zoom: number;
  /** The person has moved the map away from where it opened. */
  moved: boolean;
};

/**
 * The window an address is pinned in: the map moves under a pin standing in its middle. It opens on the pin the address
 * holds, else on what the lookup finds for it; else on what it finds for the address after its first comma, else on the
 * shop (else the country), and there "Xong" waits until the person has moved the map and stands close enough, so that no
 * point but the door's is saved. A map that cannot be drawn says so and offers another try; the form behind keeps all it
 * holds.
 */
export function PinWindow({
  on,
  address,
  pin,
  onDone,
  onRemove,
  onClose,
  done,
  noMap,
}: {
  on: PinOn;
  address: string;
  /** The point already confirmed for this address, none where there is none. */
  pin: Point | undefined;
  onDone: (point: Point) => void;
  /** None where a point cannot be taken off again. */
  onRemove?: () => void;
  onClose: () => void;
  /** The main press's words; none, "Xong". */
  done?: string;
  /** What a map that cannot be drawn says; none, that the address can still be saved. */
  noMap?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  // What the window opened with: the forms behind draw anew while it is open.
  const [asked] = useState(() => ({ on, address, pin, language: i18n.language as Language }));
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!box) return;
    let left = false;
    let stop: (() => void) | undefined;
    const open = async () => {
      const { maps, near } = asked.on;
      const found = asked.pin ?? (await maps.find(asked.address, near, asked.language));
      if (left) return;
      // Not found: the address's last parts alone (the ward, the district) are asked once, to open near them.
      const rest = asked.address.includes(',')
        ? asked.address.slice(asked.address.indexOf(',') + 1).trim()
        : '';
      const around = found || rest === '' ? null : await maps.find(rest, near, asked.language);
      if (left) return;
      const start = found ?? around ?? near ?? COUNTRY;
      const zoom = found ? ZOOM.door : (around ?? near) ? ZOOM.street : ZOOM.country;
      setSeen({ found: !!found, start, at: start, zoom, moved: false });
      const map = await maps.draw(box, start, zoom, (at, level) =>
        setSeen(
          (was) =>
            was && {
              ...was,
              at,
              zoom: level,
              moved:
                was.moved ||
                round(at.lat) !== round(was.start.lat) ||
                round(at.lng) !== round(was.start.lng),
            },
        ),
      );
      if (left) return map.stop();
      stop = map.stop;
      setDrawn(true);
    };
    open().catch(() => {
      if (!left) setFailed(true);
    });
    return () => {
      left = true;
      stop?.();
    };
  }, [box, asked]);

  const ready = drawn && seen !== null && (seen.found || (seen.moved && seen.zoom >= ZOOM.street));
  const cancel = { label: t('parts.cancel'), onClick: onClose };
  const retry = () => {
    setSeen(null);
    setDrawn(false);
    setFailed(false);
  };
  return (
    // Outside the form it was opened from: a window of its own, never a form inside a form.
    <Portal>
      <Dialog
        opened
        quiet
        onClose={onClose}
        title={t('pin.title')}
        subject={asked.address}
        acts={
          failed
            ? { main: { label: t('common.retry'), onClick: retry }, others: [cancel] }
            : {
                main: {
                  label: done ?? t('pin.done'),
                  disabled: !ready,
                  onClick: () => {
                    if (ready) onDone({ lat: round(seen.at.lat), lng: round(seen.at.lng) });
                  },
                },
                others: [
                  ...(asked.pin && onRemove ? [{ label: t('pin.remove'), onClick: onRemove }] : []),
                  cancel,
                ],
              }
        }
      >
        {failed ? (
          <FormMessage kind="warning">{noMap ?? t('pin.noMap')}</FormMessage>
        ) : (
          <Stack gap="xs">
            {seen && <Text size="sm">{t(seen.found ? 'pin.found' : 'pin.notFound')}</Text>}
            <div className={classes.frame}>
              <div ref={setBox} className={classes.map} />
              {drawn ? (
                <span className={classes.pin} aria-hidden>
                  <IconMapPinFilled />
                </span>
              ) : (
                <div className={classes.wait}>
                  <PageState state="loading" />
                </div>
              )}
            </div>
          </Stack>
        )}
      </Dialog>
    </Portal>
  );
}
