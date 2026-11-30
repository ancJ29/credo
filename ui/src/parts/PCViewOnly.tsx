import { Box, Text } from '@mantine/core';
import { Outlet } from 'react-router';
import { PageShell } from './PageShell';

/**
 * A layout route for a page made for a PC alone (the staff import). From a PC's width (`lg`, 75em)
 * the page is drawn as it is; below it the page's title, a note and the way back are drawn in its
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
        <PageShell title={title} status="ready" back={back}>
          <Text>{note}</Text>
        </PageShell>
      </Box>
      <Box visibleFrom="lg" data-testid="pc-only-page">
        <Outlet />
      </Box>
    </>
  );
}
