import { Center, Loader } from '@mantine/core';

/** The height the mark keeps, in px, while the copy is being checked. */
const CHECKING_HEIGHT = 40;

/** The spinner a pull from the top draws, above the list it refreshes: as tall as the pull (`offset`, in px) while a finger pulls, fading in as it goes, and a steady 40 px while the copy checks (`checking`), so the list below moves down for it and back after. It draws nothing at rest, and is named for a reader of the screen by `label` while it is there. */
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
