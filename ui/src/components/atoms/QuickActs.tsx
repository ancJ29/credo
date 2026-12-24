import type { FlowColour } from '@credo/shared';
import type { ReactNode } from 'react';
import classes from './QuickActs.module.css';
import { flowInk } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';

// One act of the row: its words, its icon and what a press does, or the address it leads to outside the app.
export type QuickAct = {
  key: string;
  label: string;
  // The words drawn under the icon in a phone's row where `label` is too long to stand even with its neighbours; `label` stays what a reader hears and what the act is found by (`RecordActs` draws `label` whole).
  short?: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  // Where the act is drawn: a phone's row alone, or a PC's head alone (this row leaves it out); both where not given.
  only?: 'phone' | 'pc';
  // In the PC's head the act is a button with words from 1200 and a framed icon named by them below (`RecordActs`); this row ignores it.
  tight?: boolean;
  // The colour the company gave the act: its icon is drawn in it, its words stay the page's ink; none keeps the brand's text colour.
  colour?: FlowColour;
};

/** See its gallery entry. */
export function QuickActs({ label, acts }: { label: string; acts: QuickAct[] }) {
  const sized = useSizedIcon();
  return (
    <div role="group" aria-label={label} className={classes.row}>
      {acts
        .filter(({ only }) => only !== 'pc')
        .map(({ key, label: words, short, icon, onClick, href, colour }) => {
          const inside = (
            <>
              <span
                className={classes.icon}
                style={colour === undefined ? undefined : { color: flowInk(colour) }}
                aria-hidden
              >
                {sized(icon)}
              </span>
              <span>{short ?? words}</span>
            </>
          );
          return href !== undefined ? (
            <a key={key} className={classes.act} href={href} aria-label={short && words}>
              {inside}
            </a>
          ) : (
            <button
              key={key}
              type="button"
              className={classes.act}
              onClick={onClick}
              aria-label={short && words}
            >
              {inside}
            </button>
          );
        })}
    </div>
  );
}
