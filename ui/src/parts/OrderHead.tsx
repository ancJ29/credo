import type { FlowColour, FlowIcon } from '@credo/shared';
import { Anchor, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BackLink } from '../components/atoms/BackLink';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { TitleRow } from '../components/molecules/TitleRow';
import { flowIconNode, flowTone, WIDE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import classes from './OrderHead.module.css';

/** The letters of a customer's circle: the first letter of its first two words. */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => (word.match(/\p{L}/u) ?? [''])[0].toUpperCase())
    .join('');

/** The note an order's page says where no step is left to press, in its status's own tint, words and icon. */
export function StatusNote({
  colour,
  icon,
  children,
}: {
  colour: FlowColour;
  icon?: FlowIcon | undefined;
  children: string;
}) {
  const tone = flowTone(colour)!;
  return (
    <div
      className={classes.note}
      role="note"
      style={{ background: tone.tint, color: tone.text, border: `1px solid ${tone.border}` }}
    >
      {icon !== undefined && <span className={classes.noteIcon}>{flowIconNode(icon, 18)}</span>}
      <span>{children}</span>
    </div>
  );
}

/**
 * An order's head, at every width: its number (22 px, bold, tabular) with the "⋯" menu beside it, under it the status's badge and the day and total, the
 * customer's card (the initials, the name bold in the link colour and a link where the reader may open the customer, the phone and place, a chevron), then the buttons.
 * Below 1200 that is one column (a tablet keeps the phone's order, its width held by the page); from 1200 the number, the badge and the line are on the left and the
 * buttons on the right, on one line, the card under them. There is no step bar and no way back drawn in it on a phone (the dock's); a tablet and a computer
 * keep their link back above it, and a phone editing a draft keeps its title row (the way back and "Cancel"), since the dock is not drawn then.
 */
export function OrderHead({
  number,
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
  const wide = useMatches(null, WIDE_QUERY);
  const left = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div className={classes.title}>
        <Title order={2} className={classes.number}>
          {number}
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
        <span>{facts}</span>
        {tags}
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
          {customer.to === undefined ? (
            customer.name
          ) : (
            <Anchor component={Link} to={customer.to} inherit>
              {customer.name}
            </Anchor>
          )}
        </span>
        {customer.reach !== '' && <span className={classes.reach}>{customer.reach}</span>}
      </div>
      {customer.to !== undefined && (
        <IconChevronRight className={classes.chevron} size={20} aria-hidden />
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
            <div
              className={classes.buttons}
              style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}
            >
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
