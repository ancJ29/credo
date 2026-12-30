import { IconX } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES } from '../design-system/tokens';
import classes from './PhotoSquares.module.css';

/** One photo as a square draws it: its picture, or none yet; `busy` while it is made or its address is read. */
export type Square = { id: string; src?: string | undefined; busy?: boolean };

/** The photo opened, as wide as its window. A picture that did not load says so, with a press that reads it again. */
function PhotoFull({
  src,
  name,
  onClose,
  onRetry,
}: {
  src: string;
  name: string;
  onClose: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [missing, setMissing] = useState(false);
  return (
    <Dialog opened wide quiet onClose={onClose} title={name}>
      {missing ? (
        <FormMessage
          kind="warning"
          act={
            <ActionButton
              meaning="plain"
              onClick={() => {
                setMissing(false);
                onRetry();
              }}
            >
              {t('common.retry')}
            </ActionButton>
          }
        >
          {t('orders.proofMissing')}
        </FormMessage>
      ) : (
        // the address opens the photo for whoever holds it: it goes to no other site, and is no link to copy
        <img
          className={classes.full}
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setMissing(true)}
        />
      )}
    </Dialog>
  );
}

/** Photos as squares, `across` a row; a press opens one full width. A photo with no picture says it has not arrived.
 * With `onRemove` each has the press that takes it off. */
export function PhotoSquares({
  photos,
  across,
  onRemove,
  onRetry,
}: {
  photos: readonly Square[];
  across: number;
  onRemove?: (id: string) => void;
  /** Reads the addresses again. */
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<string | null>(null);
  const at = photos.findIndex(({ id }) => id === opened);
  const open = photos[at]?.src;
  if (photos.length === 0) return null;
  return (
    <>
      <ul className={classes.row} style={{ '--across': across } as React.CSSProperties}>
        {photos.map(({ id, src, busy }, place) => {
          const name = t('orders.photoAlt', { n: place + 1 });
          return (
            <li key={id} className={classes.square}>
              {busy ? (
                <div className={classes.face} aria-busy="true">
                  {t('orders.photoMaking')}
                </div>
              ) : src === undefined ? (
                <div className={classes.face}>{t('orders.photoWaiting')}</div>
              ) : (
                <button type="button" className={classes.face} onClick={() => setOpened(id)}>
                  <img src={src} alt={name} referrerPolicy="no-referrer" />
                </button>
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
      {open !== undefined && (
        <PhotoFull
          src={open}
          name={t('orders.photoAlt', { n: at + 1 })}
          onClose={() => setOpened(null)}
          onRetry={onRetry}
        />
      )}
    </>
  );
}
