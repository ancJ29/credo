import { Drawer } from '@mantine/core';
import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHEET_VARS, TOKENS } from '../../design-system/tokens';
import { InRowOnPhone } from '../../inRowOnPhone';
import classes from './BottomSheet.module.css';

// How far down a pull on a sheet's handle closes the sheet, in px.
const PULL_CLOSES = 48;

/** The pointer handlers of a bottom sheet's grab strip: a pull of it down past `PULL_CLOSES` closes the sheet, once, and a short pull, a pull up, a pull let go or a cancelled one does nothing. */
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

/** See its gallery entry. */
export function BottomSheet({
  opened,
  onClose,
  title,
  closeLabel,
  hold,
  contentStyle,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: ReactNode;
  closeLabel?: string;
  hold?: boolean;
  /** Where the sheet stands and how tall, past its own: over an open keyboard, or one height while its rows change. */
  contentStyle?: CSSProperties | undefined;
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
        content: { position: 'fixed', insetInline: 0, bottom: 0, ...contentStyle },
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
