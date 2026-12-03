import { Box } from '@mantine/core';
import { IconDeviceDesktop } from '@tabler/icons-react';
import { Outlet } from 'react-router';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { ICON_SIZES } from '../design-system/tokens';
import { PageShell } from '../parts/PageShell';

/**
 * A layout route for a page made for a PC alone (the staff import). From a PC's width (`lg`, 75em)
 * the page is drawn as it is; below it the page's title and a note in a muted panel, with the way back as a button under it, are drawn in its
 * place. The width is decided by the stylesheet (Mantine's `visibleFrom` and `hiddenFrom`), so a PC
 * never flashes the note on its first paint, and the page stays mounted under the note, so
 * narrowing a window loses nothing chosen and widening brings the page back as it was. Not a
 * check of who may use the page: the route and the server keep that.
 */
export function PCViewOnly({
  title,
  note,
  back,
}: {
  title: string;
  note: string;
  back: { href: string; children: string };
}) {
  return (
    <>
      <Box hiddenFrom="lg" data-testid="pc-only-note">
        <PageShell title={title} status="ready">
          <NoteBlock
            icon={<IconDeviceDesktop size={ICON_SIZES.bar} />}
            act={{ label: back.children, to: back.href }}
          >
            {note}
          </NoteBlock>
        </PageShell>
      </Box>
      <Box visibleFrom="lg" data-testid="pc-only-page">
        <Outlet />
      </Box>
    </>
  );
}
