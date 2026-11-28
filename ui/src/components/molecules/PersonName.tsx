import { Anchor, Group } from '@mantine/core';
import { Link } from 'react-router';
import { SPACING } from '../../design-system/tokens';
import { PersonAvatar } from '../atoms/PersonAvatar';
import { Tag } from '../atoms/Tag';

// The avatar a list’s row draws before a name: the letters, and the photo when there is one.
type AvatarLook = { letters: string; photo?: string | null };

/** A person’s name in a list: the name as a link to their page, the short name in a tag beside it, and the avatar before it where the company keeps one. */
export function PersonName({
  name,
  to,
  linkState,
  shortName,
  avatar,
}: {
  name: string;
  to: string;
  linkState?: unknown;
  shortName?: string;
  avatar?: AvatarLook;
}) {
  return (
    <Group gap={SPACING.xs} wrap="nowrap">
      {avatar && (
        <PersonAvatar name={name} letters={avatar.letters} photo={avatar.photo} place="row" />
      )}
      <Anchor component={Link} to={to} state={linkState}>
        {name}
      </Anchor>
      {shortName && <Tag>{shortName}</Tag>}
    </Group>
  );
}
