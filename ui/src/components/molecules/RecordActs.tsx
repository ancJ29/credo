import { Box, Group } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { IconAction } from '../atoms/IconAction';
import type { QuickAct } from '../atoms/QuickActs';

// The record's edit: its two states' words and what a press does. `RecordActs` draws it in the PC's head (while edited, where the read head's edit stood), and a phone's top row (`RecordTop`) its stop, its start being a press of the foot or of "⋯".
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

/** See its gallery entry. */
export function RecordActs({ acts, edit }: { acts: QuickAct[]; edit?: EditAct }) {
  return (
    <Group gap="xs" justify="flex-end">
      {acts
        .filter(({ only }) => only !== 'phone')
        .map(({ key, label, icon, onClick, href, tight }) =>
          tight ? (
            <TightAct key={key} icon={icon} label={label} onClick={onClick} href={href} />
          ) : (
            <ActionButton key={key} meaning="other" icon={icon} onClick={onClick} href={href}>
              {label}
            </ActionButton>
          ),
        )}
      {edit && (
        <ActionButton
          meaning={edit.editing ? 'quiet' : 'main'}
          // As tall as the read head's edit, whose place the stop takes.
          tall={edit.editing}
          icon={edit.editing ? undefined : <IconPencil size={ICON_SIZES.button} />}
          onClick={edit.editing ? edit.onStop : edit.onEdit}
        >
          {edit.editing ? edit.stop : edit.edit}
        </ActionButton>
      )}
    </Group>
  );
}
