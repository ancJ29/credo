import type { FlowColour, FlowIcon } from '@credo/shared';
import { Stack, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { BackLink } from '../components/atoms/BackLink';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { TitleRow, Unbroken } from '../components/molecules/TitleRow';
import { WIDE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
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
 * An order's head, at every width: its number (large, bold, tabular) with the "⋯" menu beside it, under it the status's badge and the day and total, then the
 * buttons. The customer is the information tab's, on the card a delivery note has (`OrderCustomer`).
 * On a phone and a tablet that is one column (a tablet keeps the phone's order, its width held by the page); on a computer the number, the badge and the line are on the left and the
 * buttons on the right, on one line. There is no step bar and no way back drawn in it on a phone (the dock's); a tablet and a computer
 * keep their link back above it, and a phone editing a draft keeps its title row (the way back and "Cancel"), since the dock is not drawn then.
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
  lone,
  back,
  stopEdit,
  tags,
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
  /** The one act that would have been alone in the menu, as its own button beside the others. */
  lone?: ReactNode;
  back: { href: string; children: string; parent: string };
  /** A phone editing a draft: the "Cancel" that ends it, in the title row. */
  stopEdit?: ReactNode;
  tags?: ReactNode;
  buttons: ReactNode;
}) {
  const phone = usePhone();
  const wide = useMatches(null, WIDE_QUERY);
  const left = (
    <div className={classes.left}>
      <div className={classes.title}>
        <Title order={2} className={classes.number}>
          {code === undefined ? number : <Unbroken title={number} piece={code} />}
        </Title>
        {!wide && menu}
      </div>
      <div className={classes.facts}>
        <StatusBadge
          status={status}
          word={statusWord}
          stepColour={statusColour}
          stepIcon={statusIcon}
        />
        {tags}
        <span>{facts}</span>
      </div>
    </div>
  );
  const way =
    phone && stopEdit ? (
      <TitleRow
        back={{ to: back.href, label: back.children, words: back.parent }}
        acts={stopEdit}
      />
    ) : phone ? null : (
      <BackLink {...back} />
    );
  return (
    <div className={`${classes.head} ${wide ? classes.wide : ''}`}>
      {way}
      {wide ? (
        <>
          <div className={classes.line}>
            {left}
            <div className={`${classes.buttons} ${classes.buttonsRow}`}>
              {buttons}
              {lone ?? menu}
            </div>
          </div>
        </>
      ) : (
        <>
          {left}
          {lone ? (
            <Stack gap="xs" className={classes.buttons}>
              {buttons}
              {lone}
            </Stack>
          ) : (
            <div className={classes.buttons}>{buttons}</div>
          )}
        </>
      )}
    </div>
  );
}
