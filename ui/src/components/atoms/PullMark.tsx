import { Center, Loader } from '@mantine/core';

// The height the mark keeps, in px, while the copy is being checked.
const CHECKING_HEIGHT = 40;

/** See its gallery entry. */
export function PullMark({
  offset,
  checking,
  label,
}: {
  offset: number;
  checking: boolean;
  label: string;
}) {
  if (offset === 0 && !checking) return null;
  return (
    <Center
      h={offset > 0 ? offset : CHECKING_HEIGHT}
      role="status"
      aria-label={label}
      style={{ opacity: checking ? 1 : Math.min(1, offset / CHECKING_HEIGHT), overflow: 'hidden' }}
    >
      <Loader size="sm" />
    </Center>
  );
}
