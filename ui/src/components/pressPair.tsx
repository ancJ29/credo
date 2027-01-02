import type { HTMLAttributes } from 'react';
import classes from './pressPair.module.css';

/** A phone's two presses in equal halves, each in a box of its own (`pressPair.module.css`'s `pair`): the main one written
 * second, at the right; `mainFirst`, written first, at the left. Where a name does not fit its half, one a line, the main
 * one on top. */
export function PressPair({
  mainFirst,
  ...rest
}: { mainFirst?: boolean } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={mainFirst ? `${classes.pair} ${classes.mainFirst}` : classes.pair} {...rest} />
  );
}
