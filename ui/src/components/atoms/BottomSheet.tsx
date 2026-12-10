import { Drawer } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHEET_VARS, TOKENS } from '../../design-system/tokens';
import { useSheetPull } from '../../useMatches';
import classes from './BottomSheet.module.css';

/** The frame of every bottom sheet on a phone, drawn where it stands, never in a portal: the scrim, a panel as tall as what it holds (never over nine tenths of the screen) pinned to the screen’s foot, the grab handle (a pull of its strip down closes the sheet), and the title with its close; what the sheet holds follows as `children`, a drawer body of its own. A `hold`ing sheet is shut only by its own act: not by the scrim, Escape, the handle or a close. `closeLabel` names the close for a reader of the screen where it is not the app’s own word. */
export function BottomSheet({
  opened,
  onClose,
  title,
  closeLabel,
  hold,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: ReactNode;
  closeLabel?: string;
  hold?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const pull = useSheetPull(hold ? () => {} : onClose);
  return (
    <Drawer.Root
      opened={opened}
      onClose={onClose}
      closeOnClickOutside={!hold}
      closeOnEscape={!hold}
      withinPortal={false}
      position="bottom"
      size="auto"
      // Mantine reads `size="auto"` as no size and falls back to the full height; the sheet's height is set as the variable it reads, so it is as tall as what it holds (the content's `max-height` still caps it).
      vars={SHEET_VARS}
      // Drawn in the page, Mantine's fixed `inner` has no left edge: pinned to the screen's, and the panel itself is placed against the screen’s foot.
      styles={{
        inner: { insetInlineStart: 0 },
        content: { position: 'fixed', insetInline: 0, bottom: 0 },
      }}
    >
      <Drawer.Overlay />
      <Drawer.Content className={classes.content}>
        <div className={classes.handle} data-testid="picker-handle" {...pull}>
          <div className={classes.grip} aria-hidden />
        </div>
        <Drawer.Header>
          <Drawer.Title style={TOKENS.dialogTitle}>{title}</Drawer.Title>
          {!hold && <Drawer.CloseButton aria-label={closeLabel ?? t('parts.close')} />}
        </Drawer.Header>
        {children}
      </Drawer.Content>
    </Drawer.Root>
  );
}
