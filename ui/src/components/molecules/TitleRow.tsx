import { Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { scaledPx, TYPE } from '../../design-system/tokens';
import classes from './TitleRow.module.css';
import { BackLink } from '../atoms/BackLink';

// A title row's way back: where it leads, its name for a reader of the screen and the parent's name drawn beside the chevron.
export type TitleBack = { to: string; label: string; words: string };

/** The title with `piece` (a record's code or number) held on one line, the rest wrapping as it does. */
export function Unbroken({ title, piece }: { title: string; piece: string }) {
  const at = title.indexOf(piece);
  return (
    <span>
      {title.slice(0, at)}
      <span className={classes.whole}>{piece}</span>
      {title.slice(at + piece.length)}
    </span>
  );
}

/** A phone page’s one title row, at least 44 px tall: the way back at its start where the page has a parent (a chevron and the parent’s name, the full words its name for a reader, on every page, whatever the title’s length; beside a title it takes at most half the row, with none the room the acts leave, and a long name breaks inside its place), the title where it has one (a level-2 heading at the size of its page’s `level`: a list’s or a tab page’s, the default, at the list title’s size, a form’s or a record’s at the page title’s, with a way back before it or not; it takes a second line where it is long, never cut), and the page’s icon acts at its end (drawn after the way back and before the title, so a reader of the screen meets them in the order the eye does), the last of them its main act in the brand’s colour. A list’s title is `TYPE.listTitle`, and the acts reach 8 px into the page’s side, so the last stands 8 px from the screen’s edge. */
export function TitleRow({
  title,
  level = 'list',
  whole,
  back,
  acts,
}: {
  title?: string;
  level?: 'list' | 'page';
  whole?: string;
  back?: TitleBack;
  acts?: ReactNode;
}) {
  return (
    <div
      className={classes.row}
      data-title-row
      data-titled={title ? 'true' : undefined}
      style={{ marginInlineEnd: scaledPx(-8) }}
    >
      {back && (
        <BackLink href={back.to} label={back.label} tall alone={!title}>
          {back.words}
        </BackLink>
      )}
      {acts && <div className={classes.acts}>{acts}</div>}
      {title && (
        <Title className={classes.title} {...(level === 'list' ? TYPE.listTitle : TYPE.pageTitle)}>
          {whole === undefined ? title : <Unbroken title={title} piece={whole} />}
        </Title>
      )}
    </div>
  );
}
