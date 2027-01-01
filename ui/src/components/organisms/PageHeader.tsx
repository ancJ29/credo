import { Group, Stack, Text, Title } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import type { FlowColour } from '@credo/shared';
import { useMatches } from '../../useMatches';
import { BackLink } from '../atoms/BackLink';
import { StatusBadge, type Status } from '../atoms/StatusBadge';
import { type Unit, UnitWords } from '../atoms/UnitWords';
import { Tag } from '../atoms/Tag';
import type { MenuAct } from '../atoms/ActionMenu';
import { PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import type { EditAct } from '../molecules/RecordActs';
import { TitleRow, type TitleBack } from '../molecules/TitleRow';
import { PersonName } from '../atoms/PersonName';
import classes from './PageHeader.module.css';

/** See its gallery entry. */
export function PageHeader({
  title,
  heading: drawnTitle,
  actions,
  status,
  statusWord,
  statusColour,
  subtitle,
  lead,
  back,
  phoneAct,
  titleless,
  card,
  level = 'page',
  phoneBack,
  tag,
}: {
  title: string;
  /** Drawn in the page's own heading in place of the title's words. */
  heading?: ReactNode;
  actions?: ReactNode;
  status?: Status;
  statusWord?: string | undefined;
  statusColour?: FlowColour | undefined;
  subtitle?: ReactNode;
  lead?: ReactNode;
  back?: WayBack;
  phoneAct?: ReactNode;
  titleless?: boolean;
  card?: RecordCard;
  level?: 'list' | 'page';
  phoneBack?: TitleBack;
  tag?: string | undefined;
}) {
  // `phoneBack`: the way back a phone's title row draws where the page has no `back` of its own (More's, for a page a row of the More page opened), the page's title at its side. `level`: the title's size, the page's own: `'list'` (a tab page's or a list's) draws the list title's size on a phone, `'page'` (a form's or a record's, the default) the page title's, with a way back before it or not. `card`: a record's head on a phone: the lead block (under a title row with the way back named by `card.parent`, where `back` is given), which keeps the title, the chip of a status other than `'active'`, and the line of words, code and unit (a locked record's chip stands on a line of its own under them, not beside the title); without `card` every form is as before. `back`: the way back to the parent: a link above the heading on a PC, on a phone the chevron and the parent's name in the one title row that holds the title (the name always drawn, the title taking a second line where it is long). `phoneAct`: the page's main act on a phone, the accent icon at the title row's end. `titleless`: the title is already drawn (a phone's title row).
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  if (card && phone && !titleless) {
    // A record's head on a phone, drawn as its own lead block; a title row over it only for a page whose way back is
    // given here (a record's own page has its shell's top row, which holds "⋯" and "Hủy" too).
    // A record named by its number has no code: its line is its words alone, no code face and no dot.
    const words = card.wordsBold ? (
      <PersonName name={(card.words ?? '') as string} to={card.wordsTo} />
    ) : (
      card.words
    );
    // A locked record's chip stands on a line of its own under the code and the unit, not beside the name.
    const locked = status === 'inactive' && (
      <StatusBadge status={status} word={statusWord} stepColour={statusColour} />
    );
    const line = (card.code || card.words || card.unit || locked) && (
      <Stack component="span" gap={4} align="flex-start">
        {card.code ? (
          // One inline piece, so the line's column never stacks the words and the code apart, leaving the dot hanging at a line's end.
          <span>
            {card.words && words}
            {card.words && ' · '}
            <Text span inherit c="dimmed" style={TOKENS.codeFace}>
              {card.code}
            </Text>
          </span>
        ) : (
          // one inline piece here too: words of several pieces would each take a line of their own
          card.words && <span>{words}</span>
        )}
        {card.unit && <UnitWords {...card.unit} />}
        {locked}
      </Stack>
    );
    return (
      <>
        {back && <TitleRow back={{ to: back.href, label: back.children, words: card.parent }} />}
        <PageHeader
          title={title}
          heading={drawnTitle}
          status={status === 'active' || status === 'inactive' ? undefined : status}
          statusWord={statusWord}
          statusColour={statusColour}
          subtitle={line}
          lead={lead}
        />
      </>
    );
  }
  if ((back || phoneBack) && phone && !lead && !titleless) {
    // The page's main act is the title row's own where `phoneAct` says so, never drawn twice.
    const rest = phoneAct ? undefined : actions;
    const more = !!(rest || status || subtitle);
    return (
      <Stack ref={watch} gap="xs">
        <TitleRow
          back={
            back
              ? { to: back.href, label: back.children, words: back.parent ?? back.children }
              : phoneBack
          }
          title={title}
          heading={drawnTitle}
          level={level}
          acts={phoneAct}
        />
        {more && (
          <PageHeader
            title={title}
            titleless
            actions={rest}
            status={status}
            statusWord={statusWord}
            statusColour={statusColour}
            subtitle={subtitle}
          />
        )}
      </Stack>
    );
  }
  if (back && !titleless) {
    return (
      <Stack ref={watch} gap="lg">
        <BackLink {...back} />
        <PageHeader
          title={title}
          heading={drawnTitle}
          lead={lead}
          actions={actions}
          status={status}
          statusWord={statusWord}
          statusColour={statusColour}
          subtitle={subtitle}
          tag={tag}
        />
      </Stack>
    );
  }
  const titleStyle = level === 'list' && phone ? TYPE.listTitle : TYPE.pageTitle;
  const heading = titleless ? (
    status ? (
      <StatusBadge status={status} word={statusWord} stepColour={statusColour} />
    ) : null
  ) : status ? (
    <Group gap="xs" align="center">
      <Title {...titleStyle}>{drawnTitle ?? title}</Title>
      <StatusBadge status={status} word={statusWord} stepColour={statusColour} />
    </Group>
  ) : tag ? (
    <Group gap="xs" align="center">
      <Title {...titleStyle}>{drawnTitle ?? title}</Title>
      <Tag>{tag}</Tag>
    </Group>
  ) : (
    <Title {...titleStyle}>{drawnTitle ?? title}</Title>
  );
  const text = (
    <Stack gap="xs" className={classes.text}>
      {heading}
      {subtitle && <Text c="dimmed">{subtitle}</Text>}
    </Stack>
  );
  const block = actions ? (
    <div className={classes.row}>
      {text}
      <div className={classes.acts}>{actions}</div>
    </div>
  ) : (
    text
  );
  if (!lead) return block;
  return (
    <div className={classes.lead} data-acts={actions ? '' : undefined}>
      {lead}
      <div className={classes.leadText}>{block}</div>
    </div>
  );
}

// The way back to a parent page: its address, its words (a PC's link, and a reader's name for it) and, where the words are long ("Back to the staff list"), the parent's own name, which a phone's title row draws beside its chevron.
export type WayBack = { href: string; children: string; parent?: string };

/** A record's card on a phone: its code (drawn in the code face, dimmed, after its `words`; a record named by its number, an order's, a request's or a day's, has none, and its line is its words alone), the person's `unit` (department and position, as `UnitWords` draws them) on a line of their own below, the name of the list it belongs to (the way back's words in the title row) and its edit. */
export type RecordCard = {
  code?: string;
  /** A line's words, or with a name among them that is its own link, the line's pieces. */
  words?: ReactNode;
  /** The words are a name: bold, and a link to `wordsTo` where the reader may open it. */
  wordsBold?: boolean;
  wordsTo?: string | undefined;
  unit?: Unit;
  parent: string;
  edit?: EditAct;
  /** What is typed in the edit is kept when the page is left, so a phone's way back stays while it is edited. */
  kept?: boolean;
  // A record's other acts: a phone's top row holds them in "⋯"; none draws no "⋯".
  more?: { label: string; acts: MenuAct[] };
};
