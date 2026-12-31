import {
  type Language,
  mayDelete,
  MEMO_DELETE_MS,
  MEMO_LATE,
  MEMOS_MAX,
  NOTE_MAX,
  type OrderDoc,
  type OrderMemo,
  type SavedOrder,
} from '@credo/shared';
import { Box, Divider, Group, Stack, Text, Textarea } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Caption } from '../components/atoms/Caption';
import { IconAction } from '../components/atoms/IconAction';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { Placeholder } from '../components/atoms/Placeholder';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { putOrder } from '../copies';
import { dayOf, minuteOf } from '../day';
import { ICON_SIZES, ROLES } from '../design-system/tokens';
import { failedWords } from '../failedWords';
import { newId } from '../ids';
import type { PageProps } from '../page';
import { myId } from '../sees';
import { useFirstRows } from '../useFirstRows';
import { usePhone } from '../usePhone';
import { useSave } from '../useSave';
import { staffPathFor } from './personPaths';
import classes from './OrderMemos.module.css';

/** What stands in an order's box: the words, the memo's id once they were pressed, and the words pressed with it. */
type Draft = { text: string; id?: string; tried?: string };
const EMPTY: Draft = { text: '' };

/** Kept in the app's memory, by person and order: the box survives another tab, a turn of the tablet and a way back,
 * not a reload. And how far the server's clock stands from this device's, as the last memo written taught it. */
type Memory = { drafts: Map<string, Draft>; ahead: number };
const memories = new WeakMap<QueryClient, Memory>();
function memoryOf(client: QueryClient) {
  const held = memories.get(client) ?? { drafts: new Map<string, Draft>(), ahead: 0 };
  memories.set(client, held);
  return held;
}

/** When a memo was written: the minute, and the day where it is not today's. */
function useWhen(page: PageProps) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  return (at: number) => {
    const day = dayOf(at, language);
    const today = dayOf(Date.parse(`${page.today()}T12:00:00`), language);
    return day === today ? minuteOf(at, language) : `${minuteOf(at, language)} · ${day}`;
  };
}

/** The memos of an order, newest first, a thin line between two: each who wrote it and when, then its words. `onDelete` answers the bin
 * of a memo, or none. */
export function MemoList({
  page,
  memos,
  onDelete,
}: {
  page: PageProps;
  memos: readonly OrderMemo[];
  onDelete?: (memo: OrderMemo) => (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const when = useWhen(page);
  const first = useFirstRows(memos.length);
  return (
    <Stack gap="md">
      {memos
        .toReversed()
        .slice(0, first.shown)
        .map((memo, at) => {
          const remove = onDelete?.(memo);
          const to = phone || memo.by.id === null ? undefined : staffPathFor(page.user, memo.by.id);
          return (
            <Fragment key={memo.id}>
              {at > 0 && <Divider color={ROLES.border} />}
              <Box>
                <Group wrap="nowrap" justify="space-between">
                  <Caption>
                    <NamedIn quiet sentence={NAME_MARK} name={memo.by.name} to={to} />
                    {` · ${when(memo.at)}`}
                  </Caption>
                  {remove && (
                    <IconAction
                      danger
                      label={t('memos.remove')}
                      icon={<IconTrash size={ICON_SIZES.button} aria-hidden />}
                      onClick={remove}
                    />
                  )}
                </Group>
                <Text className={classes.words}>{memo.text}</Text>
              </Box>
            </Fragment>
          );
        })}
      {first.more}
    </Stack>
  );
}

/** An order's memos under its box. The box is drawn while the company keeps memos and the order holds fewer
 * than the most. Its writer alone sees a memo's bin, for 5 minutes, and it goes by itself. */
export function OrderMemos({ page, doc }: { page: PageProps; doc: OrderDoc }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const save = useSave<OrderDoc>(page);
  const removal = useSave<OrderDoc>(page);
  const [asked, setAsked] = useState<OrderMemo | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const id = doc.record.id;
  const memos = doc.memos ?? [];
  const me = myId(page.user);
  const memory = memoryOf(client);
  const key = `${me ?? ''} ${id}`;
  const [draft, setDrafted] = useState<Draft>(() => memory.drafts.get(key) ?? EMPTY);
  const keep = (next: Draft) => {
    memory.drafts.set(key, next);
    setDrafted(next);
  };
  // A memo that came with the copy under the box's id, its answer having been lost, empties the box.
  const landed = memos.some((memo) => memo.id === draft.id) && draft.text.trim() === draft.tried;
  if (landed) keep(EMPTY);

  // The server's clock decides; this is its time as near as the page knows it.
  const served = Math.max(now, ...memos.map((memo) => memo.at - memory.ahead)) + memory.ahead;
  const ends = memos
    .filter((memo) => mayDelete(memo, me, served))
    .map((memo) => memo.at + MEMO_DELETE_MS - served);
  const next = ends.length === 0 ? null : Math.min(...ends) + 1;
  useEffect(() => {
    if (next === null) return;
    const timer = setTimeout(() => {
      setNow(Date.now());
    }, next);
    return () => clearTimeout(timer);
  }, [next]);

  const stored = (saved: SavedOrder) => putOrder(client, saved);
  const press = () => {
    const text = draft.text.trim();
    // the same words pressed again are the same memo; changed words are a new one
    const again = draft.tried === text;
    const memoId = again ? draft.id! : newId();
    keep({ text: draft.text, id: memoId, tried: text });
    void save
      .run(() => page.api.addOrderMemo(id, { id: memoId, text }))
      .then((done) => {
        if (!done) return;
        const written = done.doc.memos?.find((memo) => memo.id === memoId);
        // the first press alone tells the two clocks apart: a press again may be answered an older memo
        if (written && !again) memory.ahead = written.at - Date.now();
        keep(EMPTY);
        setNow(Date.now());
        stored(done.doc);
      });
  };
  const remove = () => {
    void removal
      .run(() => page.api.deleteOrderMemo(id, asked!.id))
      .then((done) => {
        if (!done) return;
        setAsked(null);
        stored(done.doc);
      });
  };

  const full = memos.length >= MEMOS_MAX;
  return (
    <Stack gap="md" maw={640}>
      {page.memos && full && <Text>{t('memos.full')}</Text>}
      {page.memos && !full && (
        <Stack gap="xs" align="flex-start">
          <Textarea
            w="100%"
            autosize
            minRows={2}
            maxRows={8}
            maxLength={NOTE_MAX}
            aria-label={t('memos.write')}
            placeholder={t('memos.write')}
            readOnly={save.busy}
            value={draft.text}
            onChange={(event) => keep({ ...draft, text: event.currentTarget.value })}
          />
          <ActionButton
            meaning="other"
            busy={save.busy}
            disabled={draft.text.trim() === ''}
            onClick={press}
          >
            {t('memos.save')}
          </ActionButton>
          {save.outcome && (
            <FormMessage kind="error">{failedWords(t, t('memos.failed'), save.detail)}</FormMessage>
          )}
        </Stack>
      )}
      {memos.length === 0 ? (
        <Placeholder>{t('memos.none')}</Placeholder>
      ) : (
        <MemoList
          page={page}
          memos={memos}
          onDelete={(memo) =>
            mayDelete(memo, me, served)
              ? () => {
                  removal.clear();
                  setAsked(memo);
                }
              : undefined
          }
        />
      )}
      {asked && (
        <Dialog
          opened
          onClose={() => setAsked(null)}
          title={t('memos.removeAsk')}
          problem={
            removal.outcome ? failedWords(t, t('memos.removeFailed'), removal.detail) : undefined
          }
          acts={
            // too late by the server's clock: no press can delete it any more, so the window offers the way out alone
            removal.detail === MEMO_LATE
              ? { main: { label: t('parts.close'), onClick: () => setAsked(null) } }
              : {
                  main: { label: t('setup.remove'), onClick: remove, busy: removal.busy },
                  others: [{ label: t('parts.cancel'), onClick: () => setAsked(null) }],
                  danger: true,
                }
          }
          confirm={{ tone: 'danger', icon: <IconTrash size={ICON_SIZES.mark} />, lines: [] }}
        >
          <Text className={classes.words}>{asked.text}</Text>
        </Dialog>
      )}
    </Stack>
  );
}
