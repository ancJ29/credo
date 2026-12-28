import { Anchor, Text } from '@mantine/core';
import type { MouseEvent } from 'react';
import { Link } from 'react-router';
import { PRESS, PRESS_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

// A quiet link's style where a finger presses: it stands in running text or a table's cell, and an inline box takes vertical padding without moving its line or its neighbours, so the press is `PRESS` and the words stay where they were.
const INLINE_PRESS = { paddingBlock: `calc((${PRESS} - 1.15em) / 2)` } as const;

const ONE_LINE = { whiteSpace: 'nowrap' } as const;

/** See its gallery entry. */
export function PersonName({
  name,
  to,
  onClick,
  quiet,
  whole,
}: {
  name: string;
  to?: string | undefined;
  onClick?: (event: MouseEvent) => void;
  quiet?: boolean;
  /** Kept on one line: a table's cell whose column the others squeeze. */
  whole?: boolean;
}) {
  const finger = useMatches(null, PRESS_QUERY);
  const weight = quiet ? {} : TYPE.bodyStrong;
  const line = whole ? ONE_LINE : undefined;
  if (to === undefined) {
    if (!quiet)
      return (
        <Text span inherit {...weight} style={line}>
          {name}
        </Text>
      );
    return whole ? <span style={line}>{name}</span> : <>{name}</>;
  }
  return (
    <Anchor
      component={Link}
      to={to}
      inherit
      {...weight}
      style={quiet && finger ? { ...INLINE_PRESS, ...line } : line}
      onClick={onClick}
    >
      {name}
    </Anchor>
  );
}

/** The mark a sentence is written with where a name stands in it that is then drawn as `PersonName` (`<NamedIn>`): pass it as the sentence's `name`. */
export const NAME_MARK = '\u2063';

/** A sentence written with `NAME_MARK` where a name stands, drawn with that name as `PersonName`; `quiet` with no page to go to is the sentence alone, one piece of text. */
export function NamedIn({
  sentence,
  name,
  to,
  quiet,
  onClick,
}: {
  sentence: string;
  name: string;
  to?: string | undefined;
  quiet?: boolean;
  onClick?: (() => void) | undefined;
}) {
  const [before = '', ...rest] = sentence.split(NAME_MARK);
  if (quiet && to === undefined) return <>{[before, ...rest].join(name)}</>;
  return (
    <>
      {before}
      <PersonName name={name} to={to} quiet={quiet} onClick={onClick} />
      {rest.join(NAME_MARK)}
    </>
  );
}
