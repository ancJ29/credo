import type { ReactNode } from 'react';
import classes from './QuickActs.module.css';
import { useSizedIcon } from '../../useMatches';

// One act of the row: its words, its icon and what a press does, or the address it leads to outside the app.
export type QuickAct = {
  key: string;
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
};

/** A record’s acts in one row: equal columns (up to four), each an icon over its words, 64 px tall, a press or a link to an address outside the app (a phone call’s `tel:`). The words are whole, wrapping to a second line and never cut. The row is named for a reader of the screen by `label`. */
export function QuickActs({ label, acts }: { label: string; acts: QuickAct[] }) {
  const sized = useSizedIcon();
  return (
    <div role="group" aria-label={label} className={classes.row}>
      {acts.map(({ key, label: words, icon, onClick, href }) => {
        const inside = (
          <>
            <span className={classes.icon} aria-hidden>
              {sized(icon)}
            </span>
            <span>{words}</span>
          </>
        );
        return href !== undefined ? (
          <a key={key} className={classes.act} href={href}>
            {inside}
          </a>
        ) : (
          <button key={key} type="button" className={classes.act} onClick={onClick}>
            {inside}
          </button>
        );
      })}
    </div>
  );
}
