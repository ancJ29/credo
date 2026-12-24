import { Checkbox, ScrollArea, Stack, Text } from '@mantine/core';
import { IconColumns3 } from '@tabler/icons-react';
import { ICON_SIZES, SPACING, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { ButtonPopover } from '../atoms/ButtonPopover';

/** One group of ticks: its key, the words of its small heading and its items, each its key, its words and whether it is ticked. */
export type ColumnTicks = {
  key: string;
  label: string;
  items: { key: string; label: string; ticked: boolean }[];
};

/** The words the part says: the button’s, its name for a reader of the screen and the foot’s “back to default”. */
export type ColumnWords = { button: string; name: string; reset: string };

/** See its gallery entry. */
export function ColumnChoice({
  words,
  groups,
  onTick,
  onReset,
}: {
  words: ColumnWords;
  groups: ColumnTicks[];
  onTick: (key: string, ticked: boolean) => void;
  onReset?: () => void;
}) {
  return (
    <ButtonPopover
      button={(opened) => (
        <ActionButton
          meaning="other"
          expanded={opened}
          icon={<IconColumns3 size={ICON_SIZES.button} />}
          label={words.name}
        >
          {words.button}
        </ActionButton>
      )}
    >
      <ScrollArea.Autosize mah={360} type="auto">
        <Stack gap="md">
          {groups.map(({ key, label, items }) => (
            <Stack key={key} gap={SPACING.xs} role="group" aria-label={label}>
              <Text {...TYPE.fieldLabel}>{label}</Text>
              {items.map((item) => (
                <Checkbox
                  key={item.key}
                  label={item.label}
                  checked={item.ticked}
                  onChange={(event) => onTick(item.key, event.currentTarget.checked)}
                />
              ))}
            </Stack>
          ))}
        </Stack>
      </ScrollArea.Autosize>
      {onReset && (
        <Stack mt="md">
          <ActionButton meaning="quiet" onClick={onReset}>
            {words.reset}
          </ActionButton>
        </Stack>
      )}
    </ButtonPopover>
  );
}
