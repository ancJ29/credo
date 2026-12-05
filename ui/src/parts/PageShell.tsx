import { Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import type { Status } from '../components/atoms/StatusBadge';
import { PageHeader } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';

// A page whose data is read elsewhere passes no retry: the failed state's button then does nothing.
const NO_RETRY = () => undefined;

/**
 * The shell of a list page: the heading, an optional action row beside it, and the body inside the
 * `Loaded` wrapper. A client's own list page takes this rather than writing the shell again. `status`
 * is the data's load state; `recordStatus` is the status of the record the page shows, a chip beside
 * the title, `subtitle` the line under it, `lead` a picture before it and `tags` words after it, and
 * `back` the way back (a link above the title; on a phone the chevron and the parent's name in the one title row that holds the title, with `phoneAct`, the page's main act, as the accent icon at its end), `actsBeside` a phone's acts on the title's line, and `head` the phone's own title row, drawn in place of the way back and the heading (a list's `ListHead`). The heading is `PageHeader`'s, the one way on every page.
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
  children: ReactNode;
}) {
  return (
    <Stack gap={head ? 'xs' : 'lg'}>
      {head ?? (
        <PageHeader
          title={title}
          back={back}
          phoneAct={phoneAct}
          actions={actions}
          status={recordStatus}
          subtitle={subtitle}
          lead={lead}
          tags={tags}
          actsBeside={actsBeside}
        />
      )}
      <Loaded status={status} onRetry={onRetry ?? NO_RETRY}>
        {children}
      </Loaded>
    </Stack>
  );
}
