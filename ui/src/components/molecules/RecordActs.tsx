import { Box, Group } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../atoms/ActionMenu';
import { IconAction } from '../atoms/IconAction';
import type { QuickAct } from '../atoms/QuickActs';

// The record's edit: its two states' words and what a press does. `RecordActs` draws it in the PC's head, and the phone's title row (`PageHeader`'s `card`) at the end of its row.
export type EditAct = {
  editing: boolean;
  // The words of the act that starts the edit, and of the one that stops it.
  edit: string;
  stop: string;
  onEdit: () => void;
  // Absent where the page draws its own stop (a head that replaces the page header).
  onStop?: () => void;
};

// A head act that is `tight`: a framed button with its words from the PC's width, and below it (a tablet's head is narrower) the same act as a framed icon named by them. Both are drawn and the stylesheet hides one, so the first paint is already the right one.
function TightAct({
  icon,
  label,
  onClick,
  href,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  href?: string;
}) {
  return (
    <>
      <ActionButton meaning="other" icon={icon} onClick={onClick} href={href} visibleFrom="lg">
        {label}
      </ActionButton>
      <Box hiddenFrom="lg">
        <IconAction framed label={label} icon={icon} onClick={onClick} href={href} />
      </Box>
    </>
  );
}

// Acts that keep their place in the row unseen and out of reach: no box of their own, so each stands as it would.
const KEPT = { display: 'contents', visibility: 'hidden' } as const;

/** A record's acts in the head from 768, one row: each act of the list (the ones that are not `only` a phone's) as a framed button with its icon and words, a `tight` one as `TightAct` is; then the edit, the main act, or "stop" in a quiet button while editing; then the "⋯" menu, where it holds acts. Given `keepPlace` (a record being edited), the acts and the menu keep their place unseen and unpressable, so "stop" stands in the acts' row where the edit stood. */
export function RecordActs({
  acts,
  edit,
  menu,
  keepPlace,
}: {
  acts: QuickAct[];
  edit?: EditAct;
  menu?: { label: string; acts: MenuAct[] };
  keepPlace?: boolean;
}) {
  const kept = (node: ReactNode) =>
    keepPlace ? (
      <Box aria-hidden style={KEPT}>
        {node}
      </Box>
    ) : (
      node
    );
  return (
    <Group gap="xs" wrap="nowrap">
      {kept(
        acts
          .filter(({ only }) => only !== 'phone')
          .map(({ key, label, icon, onClick, href, tight }) =>
            tight ? (
              <TightAct key={key} icon={icon} label={label} onClick={onClick} href={href} />
            ) : (
              <ActionButton key={key} meaning="other" icon={icon} onClick={onClick} href={href}>
                {label}
              </ActionButton>
            ),
          ),
      )}
      {edit && (
        <ActionButton
          meaning={edit.editing ? 'quiet' : 'main'}
          icon={edit.editing ? undefined : <IconPencil size={ICON_SIZES.button} />}
          onClick={edit.editing ? edit.onStop : edit.onEdit}
        >
          {edit.editing ? edit.stop : edit.edit}
        </ActionButton>
      )}
      {menu && menu.acts.length > 0 && kept(<ActionMenu label={menu.label} acts={menu.acts} />)}
    </Group>
  );
}
