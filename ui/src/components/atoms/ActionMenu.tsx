import { ActionIcon, Menu } from '@mantine/core';
import { IconDots } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES, TONES } from '../../design-system/tokens';

// One act of the menu: its words and icon, what it does, and whether it is a danger.
export type MenuAct = { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean };

/** The button of three dots and the menu of acts it opens, drawn where it stands but placed against the window (`fixed`), so a list's scroll frame never cuts it and it flips above the button near the window's foot (open by itself, or held open by `opened` and `onChange` where its parent draws it in more than one form), each with its words and icon: the dangers come last, after a line, in the danger tone, so what opens a confirm is never read as a plain act. */
export function ActionMenu({
  label,
  acts,
  opened,
  onChange,
  describedBy,
}: {
  label: string;
  acts: MenuAct[];
  opened?: boolean;
  onChange?: (opened: boolean) => void;
  describedBy?: string;
}) {
  const plain = acts.filter(({ danger }) => !danger);
  const dangers = acts.filter(({ danger }) => danger);
  const item = ({ label: words, icon, onClick, danger }: MenuAct) => (
    <Menu.Item
      key={words}
      leftSection={icon}
      color={danger ? TONES.danger : undefined}
      onClick={onClick}
    >
      {words}
    </Menu.Item>
  );
  return (
    <Menu
      position="bottom-end"
      withinPortal={false}
      floatingStrategy="fixed"
      opened={opened}
      onChange={onChange}
    >
      <Menu.Target>
        <ActionIcon
          variant="default"
          size="input-sm"
          aria-label={label}
          aria-describedby={describedBy}
        >
          <IconDots size={ICON_SIZES.button} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {plain.map(item)}
        {plain.length > 0 && dangers.length > 0 && <Menu.Divider />}
        {dangers.map(item)}
      </Menu.Dropdown>
    </Menu>
  );
}
