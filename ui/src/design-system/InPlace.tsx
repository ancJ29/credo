import { Box, MantineThemeProvider } from '@mantine/core';
import type { ReactNode } from 'react';
import { APART } from '../mock/Frame';

/** The room an open dialog needs inside its own picture: a plate holds what is fixed in it, so a box shorter than the dialog would cut it. */
const DIALOG_ROOM = 560;

/**
 * A sample whose dialog opens in place, in the gallery's own width: a box tall enough for the open dialog, and the dialog
 * leaving the gallery's scroll and focus alone (as a frame drawn apart does), so the columns stay free while it is open.
 */
export function InPlace({ children }: { children: ReactNode }) {
  return (
    <MantineThemeProvider inherit theme={APART}>
      <Box mih={DIALOG_ROOM}>{children}</Box>
    </MantineThemeProvider>
  );
}
