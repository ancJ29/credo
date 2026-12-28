import type { Language, Point } from '@credo/shared';
import { Portal, Stack, Text } from '@mantine/core';
import { IconMapPinFilled } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import type { PinOn } from '../pin';
import type { Found } from '../placeHits';
import classes from './PinWindow.module.css';

/** How close the map stands: at an address found or pinned, at the shop's own place, over the whole country. */
const ZOOM = { door: 16, street: 15, country: 5 };
/** The sentence over the map, by what it opened on. */
const SAYS = { door: 'pin.found', street: 'pin.streetOnly', none: 'pin.notFound' } as const;
/** The middle of Vietnam, where the map opens with nothing to go by. */
const COUNTRY: Point = { lat: 16, lng: 106 };
/** A point as it is kept: about ten centimetres. */
const round = (degrees: number) => Number(degrees.toFixed(6));

type Seen = {
  /** What the map opened on: the door (pinned before, or found), the street alone, or neither. */
  opened: keyof typeof SAYS;
  /** The map's own words for the place found, none for a pin. */
  words: string;
  start: Point;
  /** What stands under the pin now. */
  at: Point;
  zoom: number;
  /** The person has moved the map away from where it opened. */
  moved: boolean;
};

/**
 * The window an address is pinned in: the map moves under a pin standing in its middle. It opens on the pin the address
 * holds, else on what the lookup finds for it (`findPlace.ts`): the door, the street or only its area, else on the shop
 * (else the country). "Xong" is open at once on a door alone; elsewhere it waits until the person has moved the map and
 * stands close enough, so that no point but the door's is saved. The words of a door or a street found stand under the
 * address, so that a wrong ward is seen. A map that cannot be drawn says so and offers another try; the form behind keeps
 * all it holds.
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
      const place: Found | null = asked.pin
        ? { point: asked.pin, words: '', at: 'door' }
        : await maps.find(asked.address, near, asked.language);
      if (left) return;
      const opened = place === null || place.at === 'area' ? 'none' : place.at;
      const start = place?.point ?? near ?? COUNTRY;
      const zoom = opened === 'door' ? ZOOM.door : (place ?? near) ? ZOOM.street : ZOOM.country;
      const words = opened === 'none' ? '' : place!.words;
      setSeen({ opened, words, start, at: start, zoom, moved: false });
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

  const ready =
    drawn && seen !== null && (seen.opened === 'door' || (seen.moved && seen.zoom >= ZOOM.street));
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
                  // disabled until there is a point to take
                  onClick: () => onDone({ lat: round(seen!.at.lat), lng: round(seen!.at.lng) }),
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
            {seen?.words && <Caption>{seen.words}</Caption>}
            {seen && <Text size="sm">{t(SAYS[seen.opened])}</Text>}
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
