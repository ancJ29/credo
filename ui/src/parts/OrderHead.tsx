import type { FlowColour, FlowIcon } from '@credo/shared';
import { Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { BackLink } from '../components/atoms/BackLink';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { TitleRow, Unbroken } from '../components/molecules/TitleRow';
import { usePhone } from '../usePhone';
import { ActRow } from './ActRow';
import classes from './OrderHead.module.css';

/** The letters of a customer's or a driver's circle: the first letter of each of the last two words that hold one, as a
 * Vietnamese name is told apart, read from the part of the name before its first comma (what follows says who they are,
 * not their name); the whole name where that part holds no letter. */
export const initialsOf = (name: string) => lettersOf(name.split(',', 1)[0]) || lettersOf(name);

const lettersOf = (words: string) =>
  words
    .split(/\s+/)
    .flatMap((word) => word.match(/\p{L}/u) ?? [])
    .slice(-2)
    .map((letter) => letter.toUpperCase())
    .join('');

/**
 * A record's head: an order's at every width, a delivery note's from 768. On a phone: the number (large, bold, tabular)
 * with the "⋯" menu beside it, under it the status's badge and the day and total, then the buttons; there is no step bar
 * and no way back drawn in it (the dock's), and a draft being edited keeps its title row (the way back and "Cancel"),
 * since the dock is not drawn then. From 768: the way back, one line of the number, the badge with its marks and, at its
 * end, the day; then one row of acts from the left, the "⋯" among them: what `buttons` marks `data-act="take"` stands at
 * the row's right end and what it marks `under` goes below the row (`MoveRow`'s `inline`). The customer is not the
 * head's: the card under it names them.
 */
export function OrderHead({
  number,
  code,
  status,
  statusWord,
  statusColour,
  statusIcon,
  facts,
  menu,
  back,
  stopEdit,
  tags,
  rest,
  buttons,
}: {
  number: string;
  /** The number's code inside `number`, never broken across two lines. */
  code?: string;
  status: Status;
  statusWord: string | undefined;
  statusColour: FlowColour | undefined;
  statusIcon: FlowIcon | undefined;
  /** The day and total, drawn grey after the badge. */
  facts: string;
  /** The "⋯" menu. */
  menu: ReactNode;
  back: { href: string; children: string; parent: string };
  /** A phone editing a draft: the "Cancel" that ends it, in the title row. */
  stopEdit?: ReactNode;
  tags?: ReactNode;
  /** Under the badge of an order delivered in part: where the rest stands. */
  rest?: string | undefined;
  buttons: ReactNode;
}) {
  const phone = usePhone();
  const title = (
    <Title order={2} className={classes.number}>
      {code === undefined ? number : <Unbroken title={number} piece={code} />}
    </Title>
  );
  const badge = (
    <>
      <StatusBadge
        status={status}
        word={statusWord}
        stepColour={statusColour}
        stepIcon={statusIcon}
      />
      {tags}
    </>
  );
  if (!phone)
    return (
      <div className={classes.head}>
        <BackLink {...back} />
        <div className={classes.line}>
          <div className={classes.heading}>
            {title}
            {badge}
          </div>
          {facts !== '' && <span className={classes.day}>{facts}</span>}
        </div>
        {rest !== undefined && <Text>{rest}</Text>}
        <ActRow>
          {buttons}
          {menu && <div data-act="menu">{menu}</div>}
        </ActRow>
      </div>
    );
  return (
    <div className={classes.head}>
      {stopEdit && (
        <TitleRow
          back={{ to: back.href, label: back.children, words: back.parent }}
          acts={stopEdit}
        />
      )}
      <div className={classes.left}>
        <div className={classes.title}>
          {title}
          {menu}
        </div>
        <div className={classes.facts}>
          {badge}
          <span>{facts}</span>
        </div>
        {rest !== undefined && <Text>{rest}</Text>}
      </div>
      <div className={classes.buttons}>{buttons}</div>
    </div>
  );
}
