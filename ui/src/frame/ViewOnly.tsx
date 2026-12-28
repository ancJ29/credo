import { Box } from '@mantine/core';
import { IconDeviceDesktop, IconDeviceMobile } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { ICON_SIZES } from '../design-system/tokens';
import { PageShell } from '../parts/PageShell';

/** What the note says in the page's place: the page's title, the line and the way back as a button under it. */
type Note = { title: string; note: string; back: { href: string; children: string } };

/**
 * A layout route for a page made for one kind of device alone: on it the page is drawn as it is; on the others the page's
 * title and a note in a muted panel, with the way back, are drawn in its place. A PC's width starts at `lg` (75em); a
 * phone's page is drawn on a tablet too. The width is decided by the stylesheet (Mantine's `visibleFrom` and
 * `hiddenFrom`), so neither flashes the other on its first paint, and the page stays mounted under the note, so
 * a window narrowed or a tablet turned loses nothing chosen. Not a check of who may use the page: the route
 * and the server keep that.
 */
function ViewOnly({ device, title, note, back }: Note & { device: 'pc' | 'phone' }) {
  const pc = device === 'pc';
  const Icon = pc ? IconDeviceDesktop : IconDeviceMobile;
  return (
    <>
      <Box
        {...(pc ? { hiddenFrom: 'lg' } : { visibleFrom: 'lg' })}
        data-testid={`${device}-only-note`}
      >
        <PageShell title={title} status="ready">
          <NoteBlock
            icon={<Icon size={ICON_SIZES.bar} />}
            act={{ label: back.children, to: back.href }}
          >
            {note}
          </NoteBlock>
        </PageShell>
      </Box>
      <Box
        {...(pc ? { visibleFrom: 'lg' } : { hiddenFrom: 'lg' })}
        data-testid={`${device}-only-page`}
      >
        <Outlet />
      </Box>
    </>
  );
}

/** A page made for a PC alone (the imports). */
export const PCViewOnly = (props: Note) => <ViewOnly device="pc" {...props} />;

/** A page made for a phone alone (the driver's delivery): a route marked `phoneOnly`. A PC is told that the address is a phone's. */
export function PhoneViewOnly({ title, back }: Omit<Note, 'note'>) {
  const { t } = useTranslation();
  return <ViewOnly device="phone" title={title} note={t('common.phoneOnly')} back={back} />;
}
