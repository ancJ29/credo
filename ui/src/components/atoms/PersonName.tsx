import { Anchor, Text } from '@mantine/core';
import { Link } from 'react-router';
import { TYPE } from '../../design-system/tokens';

/** A person's or a customer's name as an order or a delivery names them: bold, and a link to their page where `to` says it (whoever may open it); a name with no page to go to (a walk-in buyer, a person with no right to open it, a name the log kept with no id) is bold alone. `onClick` is for a window that closes as the link is followed. */
export function PersonName({
  name,
  to,
  onClick,
}: {
  name: string;
  to?: string | undefined;
  onClick?: () => void;
}) {
  return to === undefined ? (
    <Text span inherit {...TYPE.bodyStrong}>
      {name}
    </Text>
  ) : (
    <Anchor component={Link} to={to} inherit {...TYPE.bodyStrong} onClick={onClick}>
      {name}
    </Anchor>
  );
}

/** The mark a sentence is written with where a name stands in it that is then drawn as `PersonName` (`<NamedIn>`): pass it as the sentence's `name`. */
export const NAME_MARK = '\u2063';

/** A sentence written with `NAME_MARK` where a name stands, drawn with that name as `PersonName`. */
export function NamedIn({
  sentence,
  name,
  to,
}: {
  sentence: string;
  name: string;
  to?: string | undefined;
}) {
  const [before = '', ...rest] = sentence.split(NAME_MARK);
  return (
    <>
      {before}
      <PersonName name={name} to={to} />
      {rest.join(NAME_MARK)}
    </>
  );
}
