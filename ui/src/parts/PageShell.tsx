import { Stack } from '@mantine/core';
import type { FlowColour, FlowIcon } from '@credo/shared';
import { useCallback, useState, type ReactNode } from 'react';
import { BottomBarContext } from '../footing';
import type { Status } from '../components/atoms/StatusBadge';
import { PageHeader, type RecordCard } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';
import { useMoreWay, useParentName } from '../frame/moreWay';
import { recordKindOf } from '../nav';
import { useRecordPage } from '../recordPage';
import { usePhone } from '../usePhone';
import { PageDock } from './PageDock';

/** The room a record page keeps at its foot for the dock: the dock's height (a press and its pill's padding), the margin under it and the phone's home bar, so the last row is never under it. */
const DOCK_FOOT =
  'calc(var(--credo-press) + 8px + 2 * var(--mantine-spacing-md) + env(safe-area-inset-bottom))';

// A page whose data is read elsewhere passes no retry: the failed state's button then does nothing.
const NO_RETRY = () => undefined;

/**
 * The shell of a list or record page: the heading, an optional action row beside it, and the body inside the
 * `Loaded` wrapper. A client's own list page takes this rather than writing the shell again. `status`
 * is the data's load state; `recordStatus` is the status of the record the page shows, a chip beside
 * the title, `subtitle` the line under it, and `lead` a picture before it, and
 * `back` the way back (a link above the title; on a phone the chevron and the parent's name in the one title row that holds the title), and `head` the phone's own title row, drawn in place of the way back and the heading (a list's `ListTitleRow`), and `card` a record's head on a phone (with `back`): the title row with the edit over the picture, the name, the code and the badges, as `PageHeader` draws it, and `level` the title's size on a phone: `'list'` for a tab page's. The heading is `PageHeader`'s, the one way on every page.
 */
export function PageShell({
  title,
  actions,
  status,
  onRetry,
  back,
  recordStatus,
  recordWord,
  recordColour,
  recordIcon,
  subtitle,
  lead,
  head,
  card,
  level,
  children,
}: {
  title: string;
  actions?: ReactNode;
  status: 'loading' | 'failed' | 'ready';
  onRetry?: () => void;
  back?: { href: string; children: string };
  recordStatus?: Status;
  recordWord?: string | undefined;
  recordColour?: FlowColour | undefined;
  recordIcon?: FlowIcon | undefined;
  subtitle?: ReactNode;
  lead?: ReactNode;
  head?: ReactNode;
  card?: RecordCard;
  level?: 'list' | 'page';
  children: ReactNode;
}) {
  const phone = usePhone();
  // A page a row of the More page opened has More before its title on a phone, where it has no parent of its own.
  const more = useMoreWay();
  // A phone's way back names the parent ("Staff"), not the long words a PC's link says ("Back to the staff list").
  const parent = useParentName(back?.href ?? '');
  // A record's page on a phone (its way back leads to a kind's list) has no app bar and no bottom bar: the frame is told, and the page draws the dock, except while it edits (the save bar holds the foot, "Cancel" the way out).
  const kind = card && back && phone ? recordKindOf(back.href) : undefined;
  useRecordPage(!!kind);
  // A page that draws a bottom bar tells its shell: the floating dock would cover the bar's main press, so it is left out.
  const [bars, setBars] = useState(0);
  const lendBar = useCallback(() => {
    setBars((held) => held + 1);
    return () => setBars((held) => held - 1);
  }, []);
  const docked = !!kind && !card?.edit?.editing && bars === 0;
  return (
    <BottomBarContext.Provider value={lendBar}>
      <Stack
        gap={head || (card && back && phone) ? 'xs' : 'lg'}
        pb={docked ? DOCK_FOOT : undefined}
      >
        {head ?? (
          <PageHeader
            title={title}
            back={back && { ...back, parent }}
            actions={actions}
            status={recordStatus}
            statusWord={recordWord}
            statusColour={recordColour}
            statusIcon={recordIcon}
            subtitle={subtitle}
            lead={lead}
            card={card}
            docked={!!kind}
            level={level}
            phoneBack={more}
          />
        )}
        <Loaded status={status} onRetry={onRetry ?? NO_RETRY}>
          {children}
        </Loaded>
        {docked && <PageDock kind={kind} back={back?.href} />}
      </Stack>
    </BottomBarContext.Provider>
  );
}
