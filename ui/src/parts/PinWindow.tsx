import { type Language, mapUrlIsValid, type Point } from '@credo/shared';
import { Portal, Stack, Text, TextInput } from '@mantine/core';
import { IconMapPinFilled, IconSearch } from '@tabler/icons-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { IconAction } from '../components/atoms/IconAction';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import { ICON_SIZES, PHONE_QUERY, PRESS } from '../design-system/tokens';
import { linkOfNumbers, pointInLink } from '../linkPoint';
import type { Maps } from '../page';
import type { PinOn } from '../pin';
import { useMatches } from '../useMatches';
import classes from './PinWindow.module.css';

/** How close the map stands: at an address found or pinned, at the shop's own place, over the whole country. */
const ZOOM = { door: 16, street: 15, country: 5 };
/** The middle of Vietnam, where the map opens with nothing to go by. */
const COUNTRY: Point = { lat: 16, lng: 106 };
/** A point as it is kept: about ten centimetres. */
const round = (degrees: number) => Number(degrees.toFixed(6));

/** The sentence over the map. */
type Says = 'pin.found' | 'pin.streetOnly' | 'pin.notFound' | 'pin.move' | 'pin.shortLink';

/** What a text searched for came to: the sentence, whether the point stands for the door, the point to show, the map's
 * words for it. */
type Result = { says: Says; sure: boolean; point?: Point | undefined; words: string };

/** A text searched: a Google Maps link or two numbers are read where they stand, any other words are looked up. */
async function searched(
  text: string,
  maps: Maps,
  near: Point | undefined,
  language: Language,
): Promise<Result> {
  const url = linkOfNumbers(text) ?? text.trim();
  if (mapUrlIsValid(url)) {
    const point = pointInLink(url);
    return point
      ? { says: 'pin.found', sure: true, point, words: '' }
      : { says: 'pin.shortLink', sure: false, words: '' };
  }
  const place = await maps.find(text, near, language);
  if (place === null || place.at === 'area')
    return { says: 'pin.notFound', sure: false, point: place?.point, words: '' };
  return place.at === 'street'
    ? { says: 'pin.streetOnly', sure: false, point: place.point, words: place.words }
    : { says: 'pin.found', sure: true, point: place.point, words: place.words };
}

type Seen = {
  says: Says;
  /** The point shown is the door (pinned before, found, or a link's). */
  sure: boolean;
  /** The map's own words for the place found, none for a pin. */
  words: string;
  start: Point;
  /** What stands under the pin now. */
  at: Point;
  zoom: number;
  /** The person has moved the map away from where it was put. */
  moved: boolean;
};

/**
 * The window a place is chosen in: the map moves under a pin standing in its middle, a search box over it. It opens on the
 * pin the address holds, else on what the lookup finds for it (`findPlace.ts`): the door, the street or only its area,
 * else on the shop (else the country). The box, which holds the address as the window opened, is searched at Enter or its
 * press alone, as often as wanted; a Google Maps link that holds its place, or two numbers, moves the map there with no
 * lookup. While a search runs its press shows it and the main press is held; on a phone the box lets the focus go, so
 * that no keyboard covers the map. The address the window opened on stands under the title. The main press is open at once on a door alone; elsewhere it waits until the person has moved the map and
 * stands close enough, so that no point but the door's is saved. A map that cannot be drawn says so and offers another
 * try; the form behind keeps all it holds.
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
  /** The point already chosen, none where there is none. */
  pin: Point | undefined;
  onDone: (point: Point) => void;
  /** None where a point cannot be taken off again. */
  onRemove?: () => void;
  onClose: () => void;
  /** The main press's words; none, "Dùng vị trí này". */
  done?: string;
  /** What a map that cannot be drawn says; none, that the address can still be saved. */
  noMap?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  // What the window opened with: the forms behind draw anew while it is open.
  const [asked] = useState(() => ({ on, address, pin, language: i18n.language as Language }));
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [query, setQuery] = useState(address);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The last search has no answer yet. */
  const [searching, setSearching] = useState(false);
  const phone = useMatches(null, PHONE_QUERY);
  const queryBox = useRef<HTMLInputElement>(null);
  /** The map as drawn, none before it and once it is taken down. */
  const map = useRef<Awaited<ReturnType<Maps['draw']>>>(null);
  /** The number of the last search: an answer to an earlier one changes nothing. */
  const last = useRef(0);

  useEffect(() => {
    if (!box) return;
    let left = false;
    const open = async () => {
      const { maps, near } = asked.on;
      const result: Result = asked.pin
        ? { says: 'pin.found', sure: true, point: asked.pin, words: '' }
        : asked.address === ''
          ? { says: 'pin.move', sure: false, words: '' }
          : await searched(asked.address, maps, near, asked.language);
      if (left) return;
      const { point, ...found } = result;
      const start = point ?? near ?? COUNTRY;
      const zoom = found.sure ? ZOOM.door : (point ?? near) ? ZOOM.street : ZOOM.country;
      setSeen({ ...found, start, at: start, zoom, moved: false });
      const made = await maps.draw(box, start, zoom, (at, level) =>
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
      if (left) return made.stop();
      map.current = made;
      setDrawn(true);
    };
    open().catch(() => {
      if (!left) setFailed(true);
    });
    return () => {
      left = true;
      map.current?.stop();
      map.current = null;
    };
  }, [box, asked]);

  const search = async () => {
    if (!map.current || query.trim() === '') return;
    const mine = ++last.current;
    setSearching(true);
    if (phone) queryBox.current?.blur();
    const { maps, near } = asked.on;
    const { point, ...found } = await searched(query, maps, near, asked.language);
    if (mine !== last.current || !map.current) return;
    setSearching(false);
    // a short link says so and leaves all else as it stood
    if (found.says === 'pin.shortLink')
      return setSeen((was) => was && { ...was, says: found.says });
    const zoom = found.sure ? ZOOM.door : ZOOM.street;
    // set before the map moves, so that the move to where it was put is not the person's
    setSeen(
      (was) =>
        was && {
          ...found,
          start: point ?? was.at,
          at: point ?? was.at,
          zoom: point ? zoom : was.zoom,
          moved: false,
        },
    );
    if (point) map.current.move(point, zoom);
  };
  // Enter searches: it must neither send this window's form nor reach the form behind it.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.nativeEvent.isComposing) void search();
  };

  // no place is taken while another is on its way
  const ready =
    drawn && !searching && seen !== null && (seen.sure || (seen.moved && seen.zoom >= ZOOM.street));
  const cancel = { label: t('parts.cancel'), onClick: onClose };
  const retry = () => {
    setSeen(null);
    setDrawn(false);
    setFailed(false);
    setSearching(false);
  };
  return (
    // Outside the form it was opened from: a window of its own, never a form inside a form.
    <Portal>
      <Dialog
        opened
        quiet
        onClose={onClose}
        title={t('pin.title')}
        subject={asked.address || undefined}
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
            <TextInput
              ref={queryBox}
              className={classes.search}
              aria-label={t('pin.search')}
              placeholder={t('pin.search')}
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={onKeyDown}
              rightSectionWidth={PRESS}
              rightSectionPointerEvents="all"
              rightSection={
                <IconAction
                  label={t('pin.searchPress')}
                  icon={<IconSearch size={ICON_SIZES.button} aria-hidden />}
                  onClick={() => void search()}
                  busy={searching}
                />
              }
            />
            {seen?.words && <Caption>{seen.words}</Caption>}
            {seen && <Text size="sm">{t(seen.says)}</Text>}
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
