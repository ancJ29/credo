import { Group, Stack, Text, Title } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { FlowColour, FlowIcon } from '@credo/shared';
import { useMatches } from '../../useMatches';
import { BackLink } from '../atoms/BackLink';
import { IconAction } from '../atoms/IconAction';
import { StatusBadge, type Status } from '../atoms/StatusBadge';
import { type Unit, UnitWords } from '../atoms/UnitWords';
import { ActionButton } from '../atoms/ActionButton';
import { Tag } from '../atoms/Tag';
import { ActionMenu, type MenuAct } from '../atoms/ActionMenu';
import { ICON_SIZES, PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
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
  statusIcon,
  subtitle,
  lead,
  back,
  phoneAct,
  titleless,
  card,
  docked,
  level = 'page',
  phoneBack,
  headAct,
  tag,
}: {
  title: string;
  /** Drawn in the page's own heading in place of the title's words. */
  heading?: ReactNode;
  actions?: ReactNode;
  status?: Status;
  statusWord?: string | undefined;
  statusColour?: FlowColour | undefined;
  statusIcon?: FlowIcon | undefined;
  subtitle?: ReactNode;
  lead?: ReactNode;
  back?: WayBack;
  phoneAct?: ReactNode;
  titleless?: boolean;
  card?: RecordCard;
  docked?: boolean;
  level?: 'list' | 'page';
  phoneBack?: TitleBack;
  headAct?: ReactNode;
  tag?: string | undefined;
}) {
  // `phoneBack`: the way back a phone's title row draws where the page has no `back` of its own (More's, for a page a row of the More page opened), the page's title at its side. `level`: the title's size, the page's own: `'list'` (a tab page's or a list's) draws the list title's size on a phone, `'page'` (a form's or a record's, the default) the page title's, with a way back before it or not. `card`: a record's head on a phone (with `back`): the title row (the way back named by `card.parent`, the edit's pencil or its cancel at its end) over the lead block, which keeps the title, the chip of a status other than `'active'`, and the line of words, code and unit (a locked record's chip stands on the unit's line, not beside the title); without `card` every form is as before. `back`: the way back to the parent: a link above the heading on a PC, on a phone the chevron and the parent's name in the one title row that holds the title (the name always drawn, the title taking a second line where it is long). `phoneAct`: the page's main act on a phone, the accent icon at the title row's end. `titleless`: the title is already drawn (a phone's title row).
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  // A phone's record head: the press that starts or stops the edit is gone with it, so the focus goes to the act in its place.
  const actsBox = useRef<HTMLSpanElement>(null);
  const pressed = useRef(false);
  const editing = card?.edit?.editing;
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    actsBox.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [editing]);
  if (back && card && phone && !titleless) {
    // A record's head on a phone: the title row (the way back, the edit's pencil or its cancel) over the card, drawn as its own lead block.
    // A record named by its number has no code: its line is its words alone, no code face and no dot.
    const words = card.wordsBold ? (
      <PersonName name={(card.words ?? '') as string} to={card.wordsTo} />
    ) : (
      card.words
    );
    // A locked record's chip stands on the unit's line, under the code, not beside the name.
    const locked = status === 'inactive' && (
      <StatusBadge
        status={status}
        word={statusWord}
        stepColour={statusColour}
        stepIcon={statusIcon}
      />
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
        {locked ? (
          <Group component="span" gap="xs">
            {card.unit && <UnitWords {...card.unit} />}
            {locked}
          </Group>
        ) : (
          card.unit && <UnitWords {...card.unit} />
        )}
      </Stack>
    );
    const { edit } = card;
    const drawn = edit?.editing ? (
      <ActionButton meaning="quiet" onClick={edit.onStop}>
        {edit.stop}
      </ActionButton>
    ) : card.more ? (
      // Where the page has other acts, the pencil is the menu's first act: one "⋯" in the corner.
      <ActionMenu
        label={card.more.label}
        acts={[
          ...(edit
            ? [
                {
                  label: edit.edit,
                  icon: <IconPencil size={ICON_SIZES.field} />,
                  onClick: edit.onEdit,
                },
              ]
            : []),
          ...card.more.acts,
        ]}
      />
    ) : edit ? (
      <IconAction
        accent
        label={edit.edit}
        icon={<IconPencil size={ICON_SIZES.bar} />}
        onClick={edit.onEdit}
      />
    ) : undefined;
    // A press in a menu's sheet reaches this too.
    const acts = drawn && (
      <span
        ref={actsBox}
        className={classes.swapped}
        onClickCapture={() => {
          pressed.current = true;
        }}
      >
        {drawn}
      </span>
    );
    return (
      <>
        {/* A docked record's way back is the dock's, and its edit (the pencil, the "⋯" or the cancel) stands at the end of the title's own line, so no row holds it alone. */}
        {!docked && (
          <TitleRow
            back={{ to: back.href, label: back.children, words: card.parent }}
            acts={acts}
          />
        )}
        <PageHeader
          title={title}
          heading={drawnTitle}
          status={status === 'active' || status === 'inactive' ? undefined : status}
          statusWord={statusWord}
          statusColour={statusColour}
          statusIcon={statusIcon}
          subtitle={line}
          lead={lead}
          headAct={docked ? acts : undefined}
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
            statusIcon={statusIcon}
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
          statusIcon={statusIcon}
          subtitle={subtitle}
          tag={tag}
        />
      </Stack>
    );
  }
  const titleStyle = level === 'list' && phone ? TYPE.listTitle : TYPE.pageTitle;
  const heading = titleless ? (
    status ? (
      <StatusBadge
        status={status}
        word={statusWord}
        stepColour={statusColour}
        stepIcon={statusIcon}
      />
    ) : null
  ) : headAct ? (
    // A phone's record: the title and its chip (the chip after the title where it fits, under it where the title is long) and, at the line's end and its top, the edit.
    <div className={classes.headRow} data-lead={lead ? '' : undefined}>
      <div className={classes.headTitle}>
        <Title {...titleStyle}>{drawnTitle ?? title}</Title>
        {status && (
          <StatusBadge
            status={status}
            word={statusWord}
            stepColour={statusColour}
            stepIcon={statusIcon}
          />
        )}
      </div>
      <div className={classes.headAct}>{headAct}</div>
    </div>
  ) : status ? (
    <Group gap="xs" align="center">
      <Title {...titleStyle}>{drawnTitle ?? title}</Title>
      <StatusBadge
        status={status}
        word={statusWord}
        stepColour={statusColour}
        stepIcon={statusIcon}
      />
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
  // The page's other acts: where it has any, the title row's end is one "⋯" menu holding the edit first and these, not the pencil.
  more?: { label: string; acts: MenuAct[] };
};
