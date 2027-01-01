import { Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { pathBefore } from '../cameFrom';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionMenu } from '../components/atoms/ActionMenu';
import type { Status } from '../components/atoms/StatusBadge';
import { PageHeader, type RecordCard } from '../components/organisms/PageHeader';
import { RecordTop } from '../components/organisms/RecordTop';
import { Loaded } from '../frame/Loaded';
import { useMoreWay, useParentName } from '../frame/moreWay';
import { recordKindOf } from '../nav';
import { useRecordPage } from '../recordPage';
import { usePhone } from '../usePhone';
import classes from './PageShell.module.css';

// A page whose data is read elsewhere passes no retry: the failed state's button then does nothing.
const NO_RETRY = () => undefined;

/**
 * The shell of a list or record page: the heading, an optional action row beside it, and the body inside the
 * `Loaded` wrapper. A client's own list page takes this rather than writing the shell again. `status`
 * is the data's load state; `recordStatus` is the status of the record the page shows, a chip beside
 * the title, `subtitle` the line under it, and `lead` a picture before it, and
 * `back` the way back (a link above the title; on a phone the chevron and the parent's name in the one title row that holds the title), and `head` the phone's own title row, drawn in place of the way back and the heading (a list's `ListTitleRow`), and `card` a record's head on a phone (with `back`): the lead block with the picture, the name, the code and the badges, as `PageHeader` draws it, and `level` the title's size on a phone: `'list'` for a tab page's. The heading is `PageHeader`'s, the one way on every page.
 *
 * A record's page on a phone (its way back leads to a kind's list) has no app bar and no bottom bar: the way back, with
 * the card's "⋯" (`card.more`) or its edit's "Hủy", is a row that stays on top (`RecordTop`), and `foot` (the next act,
 * a `PageFoot`) is drawn last, after the page's red press, and goes while the record is edited. `ownBack` is a page
 * whose own foot holds the way back: it gets no top row.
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
  head,
  card,
  level,
  foot,
  ownBack,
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
  head?: ReactNode;
  card?: RecordCard;
  level?: 'list' | 'page';
  foot?: ReactNode;
  ownBack?: boolean;
  children: ReactNode;
}) {
  const phone = usePhone();
  // A page a row of the More page opened has More before its title on a phone, where it has no parent of its own.
  const more = useMoreWay();
  // A phone's way back names the parent ("Staff"), not the long words a PC's link says ("Back to the staff list").
  const parent = useParentName(back?.href ?? '');
  const record = !!(card && back && phone && recordKindOf(back.href));
  useRecordPage(record);
  const editing = card?.edit?.editing === true;
  const topped = record && !ownBack;
  const acts = editing ? (
    card?.edit?.onStop && (
      <ActionButton meaning="quiet" onClick={card.edit.onStop}>
        {card.edit.stop}
      </ActionButton>
    )
  ) : card?.more && card.more.acts.length > 0 ? (
    <ActionMenu label={card.more.label} acts={card.more.acts} />
  ) : undefined;
  return (
    <Stack
      gap={head || (card && back && phone) ? 'xs' : 'lg'}
      className={record && !editing ? classes.record : undefined}
    >
      {topped && (
        <RecordTop
          back={
            editing && !card.kept
              ? undefined
              : { href: back.href, label: back.children, words: card.parent }
          }
          acts={acts}
          editing={editing}
          before={pathBefore}
        />
      )}
      {head ?? (
        <PageHeader
          title={title}
          back={record ? undefined : back && { ...back, parent }}
          actions={actions}
          status={recordStatus}
          subtitle={subtitle}
          lead={lead}
          card={card}
          level={level}
          phoneBack={more}
        />
      )}
      <Loaded status={status} onRetry={onRetry ?? NO_RETRY}>
        {children}
      </Loaded>
      {status === 'ready' && !editing && foot}
    </Stack>
  );
}
