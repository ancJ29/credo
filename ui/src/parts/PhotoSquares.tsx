import { IconPhoto, IconX } from '@tabler/icons-react';
import { Box } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { PHOTO_SIDE, PhotoGap } from '../components/atoms/PhotoGap';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import classes from './PhotoSquares.module.css';
import { usePicture } from './usePicture';

/** One photo as a square draws it: its picture, or why it has none: being made small, its address being read, not
 * read, past the time its company keeps photos, or, with no `state`, not arrived. */
export type Square = {
  id: string;
  src?: string | undefined;
  state?: 'making' | 'reading' | 'failed' | 'old';
};

/** A photo with no picture to show and none on its way: neither read nor held. */
export const isMissing = ({ src, state }: Square) => src === undefined && state === undefined;

/** The photo opened, as wide as its window. A picture the store no longer has says so; one that did not load says so,
 * with a press that reads it again. */
function PhotoFull({
  api,
  src,
  name,
  onClose,
  onRetry,
}: {
  api: Pick<Api, 'pictureIsGone'>;
  src: string;
  name: string;
  onClose: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const pictures = usePicture(api);
  const state = pictures.stateOf(src);
  return (
    <Dialog opened wide quiet onClose={onClose} title={name}>
      {state === 'failed' ? (
        <FormMessage
          kind="warning"
          act={
            <ActionButton
              meaning="plain"
              onClick={() => {
                pictures.retry();
                onRetry();
              }}
            >
              {t('common.retry')}
            </ActionButton>
          }
        >
          {t('orders.proofMissing')}
        </FormMessage>
      ) : state !== 'shown' ? (
        <Box h={PHOTO_SIDE}>
          <PhotoGap kind={state === 'asking' ? undefined : state} />
        </Box>
      ) : (
        // the address opens the photo for whoever holds it: it goes to no other site, and is no link to copy
        <img
          className={classes.full}
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => pictures.onError(src)}
        />
      )}
    </Dialog>
  );
}

/** Photos as squares, `across` a row; a press opens one full width. A photo with no picture says why. With `onRemove`
 * each has the press that takes it off. Under them, where the addresses were not read (`failed`) or a picture did not
 * load, that and the press that reads them; where a photo is nowhere to be sent from (`gone`), the way on. */
export function PhotoSquares({
  api,
  photos,
  across,
  onRemove,
  onRetry,
  failed = false,
  gone = false,
}: {
  api: Pick<Api, 'pictureIsGone'>;
  photos: readonly Square[];
  across: number;
  onRemove?: (id: string) => void;
  /** Reads the addresses again. */
  onRetry: () => void;
  failed?: boolean;
  gone?: boolean;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<string | null>(null);
  const at = photos.findIndex(({ id }) => id === opened);
  const open = photos[at]?.src;
  const pictures = usePicture(api);
  /** A picture that did not load, though the store did not say it has none. */
  const unloaded = photos.some(
    ({ src }) => src !== undefined && pictures.stateOf(src) === 'failed',
  );
  if (photos.length === 0) return null;
  return (
    <>
      <ul className={classes.row} style={{ '--across': across } as React.CSSProperties}>
        {photos.map(({ id, src, state }, place) => {
          const name = t('orders.photoAlt', { n: place + 1 });
          const busy = state === 'making' || state === 'reading';
          const picture = src === undefined ? undefined : pictures.stateOf(src);
          const gap = state === 'old' ? 'old' : picture === 'none' ? 'none' : undefined;
          return (
            <li key={id} className={classes.square}>
              {busy ? (
                <div className={classes.face} aria-busy="true">
                  {t(state === 'making' ? 'orders.photoMaking' : 'orders.photoReading')}
                </div>
              ) : gap ? (
                <PhotoGap kind={gap} />
              ) : picture === 'shown' ? (
                <button type="button" className={classes.face} onClick={() => setOpened(id)}>
                  <img
                    src={src}
                    alt={name}
                    referrerPolicy="no-referrer"
                    onError={() => pictures.onError(src!)}
                  />
                </button>
              ) : state === 'failed' || picture !== undefined ? (
                <div className={classes.face} role="img" aria-label={name}>
                  <IconPhoto size={ICON_SIZES.mark} className={classes.unread} aria-hidden />
                </div>
              ) : (
                <div className={classes.face}>{t('orders.photoWaiting')}</div>
              )}
              {onRemove && !busy && (
                <button
                  type="button"
                  className={classes.remove}
                  aria-label={t('orders.photoRemove', { n: place + 1 })}
                  onClick={() => onRemove(id)}
                >
                  <IconX size={ICON_SIZES.field} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {(failed || unloaded) && (
        <FormMessage
          kind="warning"
          act={
            <ActionButton
              meaning="plain"
              onClick={() => {
                pictures.retry();
                onRetry();
              }}
            >
              {t('common.retry')}
            </ActionButton>
          }
        >
          {t('orders.proofMissing')}
        </FormMessage>
      )}
      {gone && <FormMessage kind="warning">{t('orders.photoGone')}</FormMessage>}
      {open !== undefined && (
        <PhotoFull
          api={api}
          src={open}
          name={t('orders.photoAlt', { n: at + 1 })}
          onClose={() => setOpened(null)}
          onRetry={onRetry}
        />
      )}
    </>
  );
}
