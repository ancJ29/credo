import { Drawer } from '@mantine/core';
import { useRef, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHEET_VARS, TOKENS } from '../../design-system/tokens';
import { InRowOnPhone } from '../../inRowOnPhone';
import classes from './BottomSheet.module.css';

// How far down a pull on a sheet's handle closes the sheet, in px.
const PULL_CLOSES = 48;

/** The pointer handlers of a bottom sheet's grab strip: a pull of it down past `PULL_CLOSES` closes the sheet, once, and a short pull, a pull up, a pull let go or a cancelled one does nothing. Shared by the handle atom and the act sheet. */
function useSheetPull(onClose: () => void) {
  const from = useRef<number | null>(null);
  return {
    onPointerDown: (event: PointerEvent) => {
      from.current = event.clientY;
    },
    onPointerMove: (event: PointerEvent) => {
      if (from.current !== null && event.clientY - from.current > PULL_CLOSES) {
        from.current = null;
        onClose();
      }
    },
    onPointerUp: () => {
      from.current = null;
    },
    onPointerCancel: () => {
      from.current = null;
    },
  };
}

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
        <InRowOnPhone.Provider value={false}>{children}</InRowOnPhone.Provider>
      </Drawer.Content>
    </Drawer.Root>
  );
}
