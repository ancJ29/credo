import { IconX } from '@tabler/icons-react';
import { useIconSizes } from '../../iconSizes';
import classes from './HeldPhotos.module.css';

/** A photo held before it is sent: its address and its id. */
export type HeldPhoto = { id: string; picture: string };

/** See its gallery entry. */
export function HeldPhotos({
  photos,
  shown,
  onShow,
  onRemove,
  alt,
  thumb,
  remove,
  caption,
}: {
  photos: HeldPhoto[];
  shown: HeldPhoto;
  onShow: (id: string) => void;
  onRemove: (id: string) => void;
  alt: string;
  thumb: (place: number) => string;
  remove: string;
  caption: string;
}) {
  const icons = useIconSizes();
  return (
    <>
      <div className={classes.shown}>
        <img className={classes.photo} src={shown.picture} alt={alt} />
        <button
          type="button"
          className={classes.remove}
          aria-label={remove}
          onClick={() => onRemove(shown.id)}
        >
          <IconX size={icons.bar} aria-hidden />
        </button>
      </div>
      {photos.length > 1 && (
        <div className={classes.thumbs}>
          {photos.map(
            (one, at) =>
              one.id !== shown.id && (
                <div key={one.id} className={classes.thumb}>
                  <button
                    type="button"
                    className={classes.thumbShow}
                    onClick={() => onShow(one.id)}
                  >
                    <img src={one.picture} alt={thumb(at + 1)} />
                  </button>
                  <button
                    type="button"
                    className={classes.thumbRemove}
                    aria-label={remove}
                    onClick={() => onRemove(one.id)}
                  >
                    <IconX size={icons.field} aria-hidden />
                  </button>
                </div>
              ),
          )}
        </div>
      )}
      <p className={classes.caption}>{caption}</p>
    </>
  );
}
