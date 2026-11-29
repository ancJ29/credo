import { ActionIcon, Menu } from '@mantine/core';
import { IconDots } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES, TONES } from '../../design-system/tokens';

// One act of the menu: its words and icon, what it does, and whether it is a danger.
export type MenuAct = { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean };

/** The button of three dots and the menu of acts it opens, each with its words and icon: the dangers come last, after a line, in the danger tone, so what opens a confirm is never read as a plain act. */
export function ActionMenu({ label, acts }: { label: string; acts: MenuAct[] }) {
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
    <Menu position="bottom-end" withinPortal={false}>
      <Menu.Target>
        <ActionIcon variant="default" size="input-sm" aria-label={label}>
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
