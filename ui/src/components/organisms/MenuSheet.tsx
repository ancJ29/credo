import type { ReactNode } from 'react';
import { Drawer, UnstyledButton } from '@mantine/core';
import { Link } from 'react-router';
import { BottomSheet } from '../atoms/BottomSheet';
import classes from './MenuSheet.module.css';

// One row of the sheet: its words and either the address it goes to or what it does.
export type MenuSheetAct = { label: string; to?: string; onClick?: () => void };

/** See its gallery entry. */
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
  return (
    <BottomSheet opened={opened} onClose={onClose} title={title}>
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
    </BottomSheet>
  );
}
