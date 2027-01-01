import { Title } from '@mantine/core';
import type { MouseEvent, ReactNode } from 'react';
import { scaledPx, TYPE } from '../../design-system/tokens';
import classes from './TitleRow.module.css';
import { BackLink } from '../atoms/BackLink';

// A title row's way back: where it leads, its name for a reader of the screen and the parent's name drawn beside the chevron.
export type TitleBack = {
  to: string;
  label: string;
  words: string;
  /** Ahead of the link's own move, which `preventDefault` stops. */
  onClick?: (event: MouseEvent) => void;
};

/** See its gallery entry. */
export function TitleRow({
  title,
  heading,
  level = 'list',
  whole,
  back,
  acts,
  flush,
}: {
  title?: string;
  /** Drawn in the heading in place of the title's words. */
  heading?: ReactNode;
  level?: 'list' | 'page';
  whole?: string;
  back?: TitleBack;
  acts?: ReactNode;
  flush?: boolean;
}) {
  return (
    <div
      className={classes.row}
      data-title-row
      data-titled={title ? 'true' : undefined}
      style={flush ? undefined : { marginInlineEnd: scaledPx(-8) }}
    >
      {back && (
        <BackLink href={back.to} label={back.label} onClick={back.onClick} tall alone={!title}>
          {back.words}
        </BackLink>
      )}
      {acts && <div className={classes.acts}>{acts}</div>}
      {title && (
        <Title className={classes.title} {...(level === 'list' ? TYPE.listTitle : TYPE.pageTitle)}>
          {heading ?? (whole === undefined ? title : <Unbroken title={title} piece={whole} />)}
        </Title>
      )}
    </div>
  );
}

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
