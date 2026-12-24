import type { FlowColour, FlowIcon } from '@credo/shared';
import { Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { BackLink } from '../components/atoms/BackLink';
import { PersonName } from '../components/atoms/PersonName';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { TitleRow, Unbroken } from '../components/molecules/TitleRow';
import { WIDE_QUERY } from '../design-system/tokens';
import { useIconSizes } from '../iconSizes';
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
 * An order's head, at every width: its number (large, bold, tabular) with the "⋯" menu beside it, under it the status's badge and the day and total, the
 * customer's card (the initials, the name bold in the link colour and a link where the reader may open the customer, the phone and place, a chevron), then the buttons.
 * On a phone and a tablet that is one column (a tablet keeps the phone's order, its width held by the page); on a computer the number, the badge and the line are on the left and the
 * buttons on the right, on one line, the card under them. There is no step bar and no way back drawn in it on a phone (the dock's); a tablet and a computer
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
  customer,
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
  customer: { name: string; to?: string | undefined; reach: string };
  back: { href: string; children: string; parent: string };
  /** A phone editing a draft: the "Cancel" that ends it, in the title row. */
  stopEdit?: ReactNode;
  tags?: ReactNode;
  buttons: ReactNode;
}) {
  const phone = usePhone();
  const icons = useIconSizes();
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
  const card = (
    <div className={classes.card}>
      <span className={classes.initials} aria-hidden>
        {initialsOf(customer.name)}
      </span>
      <div className={classes.who}>
        <span className={classes.name}>
          <PersonName name={customer.name} to={customer.to} />
        </span>
        {customer.reach !== '' && <span className={classes.reach}>{customer.reach}</span>}
      </div>
      {customer.to !== undefined && (
        <IconChevronRight className={classes.chevron} size={icons.button} aria-hidden />
      )}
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
              {menu}
            </div>
          </div>
          {card}
        </>
      ) : (
        <>
          {left}
          {card}
          <div className={classes.buttons}>{buttons}</div>
        </>
      )}
    </div>
  );
}
