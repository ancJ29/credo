import { Avatar } from '@mantine/core';
import { SIZES } from '../../design-system/tokens';

/** A person's picture: their photo, or their letters on a tone made from their name. It is drawn small in a list's row and large on the person's page; it is a mark beside the name, so a reader of the screen skips it. */
export function PersonAvatar({
  name,
  letters,
  photo,
  place,
}: {
  name: string;
  letters: string;
  photo?: string | null;
  place: 'row' | 'page';
}) {
  return (
    <Avatar
      name={name}
      color="initials"
      src={photo ?? undefined}
      alt={name}
      size={place === 'row' ? SIZES.avatarRow : SIZES.avatarPage}
      radius={place === 'row' ? undefined : 'md'}
      aria-hidden
    >
      {letters}
    </Avatar>
  );
}
