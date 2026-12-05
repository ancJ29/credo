import type { ReactNode } from 'react';
import { Drawer, UnstyledButton } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { SHEET_VARS, TOKENS } from '../../design-system/tokens';
import { SheetHandle } from '../atoms/SheetHandle';
import classes from './MenuSheet.module.css';

// One row of the sheet: its words and either the address it goes to or what it does.
export type MenuSheetAct = { label: string; to?: string; onClick?: () => void };

/** A menu on a phone, as a bottom sheet as tall as its rows (never over nine tenths of the screen) drawn where it stands, never in a portal: a grab handle, the menu’s name as its title with a close, and one row of 52 px an act, each a link to an address in the app or a button. A press on a row does it and closes the sheet; the scrim, the close, Escape and a pull down on the handle close it unchanged. It holds no state: the screen says whether it is open. */
export function MenuSheet({
  opened,
  onClose,
  title,
  acts,
  above,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  acts: MenuSheetAct[];
  /** A row of the screen’s own drawn above the acts (the phone’s text size). */
  above?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Drawer.Root
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      position="bottom"
      size="auto"
      vars={SHEET_VARS}
      styles={{
        inner: { insetInlineStart: 0 },
        content: { position: 'fixed', insetInline: 0, bottom: 0 },
      }}
    >
      <Drawer.Overlay />
      <Drawer.Content className={classes.content}>
        <SheetHandle onClose={onClose} />
        <Drawer.Header>
          <Drawer.Title style={TOKENS.dialogTitle}>{title}</Drawer.Title>
          <Drawer.CloseButton aria-label={t('parts.close')} />
        </Drawer.Header>
        <Drawer.Body className={classes.body}>
          {above}
          {acts.map(({ label, to, onClick }) =>
            to === undefined ? (
              <UnstyledButton
                key={label}
                className={classes.row}
                onClick={() => {
                  onClose();
                  onClick?.();
                }}
              >
                {label}
              </UnstyledButton>
            ) : (
              <UnstyledButton
                key={label}
                component={Link}
                to={to}
                className={classes.row}
                onClick={onClose}
              >
                {label}
              </UnstyledButton>
            ),
          )}
        </Drawer.Body>
      </Drawer.Content>
    </Drawer.Root>
  );
}
