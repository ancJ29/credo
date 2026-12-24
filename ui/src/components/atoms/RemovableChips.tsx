import { Pill } from '@mantine/core';

// One chip: its key, what it says, and the words that name its remove button.
export type RemovableChip = { key: string; text: string; removeLabel: string };

/** See its gallery entry. */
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
