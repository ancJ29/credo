import { Pill } from '@mantine/core';

// One chip: its key, what it says, and the words that name its remove button.
export type RemovableChip = { key: string; text: string; removeLabel: string };

/** A row of chips each with a remove button, reached by the keyboard and named by `removeLabel`: a press on one asks the screen to take that chip's narrowing away. It draws what it is given and removes nothing itself. */
export function RemovableChips({
  chips,
  onRemove,
}: {
  chips: RemovableChip[];
  onRemove: (key: string) => void;
}) {
  return (
    <Pill.Group>
      {chips.map(({ key, text, removeLabel }) => (
        <Pill
          key={key}
          withRemoveButton
          onRemove={() => onRemove(key)}
          removeButtonProps={{ 'aria-label': removeLabel, 'aria-hidden': false, tabIndex: 0 }}
        >
          {text}
        </Pill>
      ))}
    </Pill.Group>
  );
}
