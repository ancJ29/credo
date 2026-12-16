import { Checkbox, Popover, ScrollArea, Stack, Text } from '@mantine/core';
import { IconColumns3 } from '@tabler/icons-react';
import { useRef, useState } from 'react';
import { ICON_SIZES, SPACING, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';

/** One group of ticks: its key, the words of its small heading and its items, each its key, its words and whether it is ticked. */
export type ColumnTicks = {
  key: string;
  label: string;
  items: { key: string; label: string; ticked: boolean }[];
};

/** The words the part says: the button’s, its name for a reader of the screen and the foot’s “back to default”. */
export type ColumnWords = { button: string; name: string; reset: string };

/** The button that lets a person choose which facts of a list’s records stand as columns of its table: “Columns” (an icon and the word), opening a popover about 280 wide, scrolling inside where it is long, with the ticks under their groups’ small headings. A press on a tick applies at once; “Back to default” stands at the foot only while the screen gives it a press (the choice differs from the default); a press outside or Escape closes it and the focus goes back to the button. It knows no record: the screen gives its words, its groups and what a tick does. */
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
  const [opened, setOpened] = useState(false);
  const target = useRef<HTMLSpanElement>(null);
  const change = (next: boolean) => {
    setOpened(next);
    if (!next) target.current?.querySelector('button')?.focus();
  };
  return (
    <Popover
      opened={opened}
      onChange={change}
      position="bottom-end"
      withinPortal={false}
      floatingStrategy="fixed"
      width={280}
      // Escape is heard on the button and in the popover below, so it closes from either and the focus goes back to the button.
      closeOnEscape={false}
    >
      <Popover.Target>
        <span
          ref={target}
          onClick={() => change(!opened)}
          onKeyDown={(event) => event.key === 'Escape' && opened && change(false)}
          style={{ display: 'inline-flex' }}
        >
          <ActionButton
            meaning="other"
            icon={<IconColumns3 size={ICON_SIZES.button} />}
            label={words.name}
          >
            {words.button}
          </ActionButton>
        </span>
      </Popover.Target>
      <Popover.Dropdown onKeyDown={(event) => event.key === 'Escape' && change(false)}>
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
      </Popover.Dropdown>
    </Popover>
  );
}
