import { Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import type { Status } from '../components/atoms/StatusBadge';
import { PageHeader, type RecordCard } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';
import { useMoreWay, useParentName } from '../frame/moreWay';
import { usePhone } from '../usePhone';

// A page whose data is read elsewhere passes no retry: the failed state's button then does nothing.
const NO_RETRY = () => undefined;

/**
 * The shell of a list or record page: the heading, an optional action row beside it, and the body inside the
 * `Loaded` wrapper. A client's own list page takes this rather than writing the shell again. `status`
 * is the data's load state; `recordStatus` is the status of the record the page shows, a chip beside
 * the title, `subtitle` the line under it, `lead` a picture before it and `tags` words after it, and
 * `back` the way back (a link above the title; on a phone the chevron and the parent's name in the one title row that holds the title, with `phoneAct`, the page's main act, as the accent icon at its end), `actsBeside` a phone's acts on the title's line, and `head` the phone's own title row, drawn in place of the way back and the heading (a list's `ListTitleRow`), and `card` a record's head on a phone (with `back`): the title row with the edit over the picture, the name, the code and the badges, as `PageHeader` draws it, and `level` the title's size on a phone: `'list'` for a tab page's. The heading is `PageHeader`'s, the one way on every page.
 */
export function PageShell({
  title,
  actions,
  status,
  onRetry,
  back,
  recordStatus,
  subtitle,
  lead,
  tags,
  actsBeside,
  phoneAct,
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
  subtitle?: ReactNode;
  lead?: ReactNode;
  tags?: ReactNode;
  actsBeside?: boolean;
  phoneAct?: ReactNode;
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
  return (
    <Stack gap={head || (card && back && phone) ? 'xs' : 'lg'}>
      {head ?? (
        <PageHeader
          title={title}
          back={back && { ...back, parent }}
          phoneAct={phoneAct}
          actions={actions}
          status={recordStatus}
          subtitle={subtitle}
          lead={lead}
          tags={tags}
          actsBeside={actsBeside}
          card={card}
          level={level}
          phoneBack={more}
        />
      )}
      <Loaded status={status} onRetry={onRetry ?? NO_RETRY}>
        {children}
      </Loaded>
    </Stack>
  );
}
