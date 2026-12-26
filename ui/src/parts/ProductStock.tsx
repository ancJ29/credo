import {
  type Language,
  readNumberText,
  STOCK_MAX,
  type StockLine,
  type StockReply,
} from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { type ActLine, ActList } from '../components/atoms/ActList';
import { RecordCode } from '../components/atoms/RecordCode';
import { FormMessage } from '../components/molecules/FormMessage';
import { ApiError } from '../api';
import { TONES, TYPE } from '../design-system/tokens';
import { newId } from '../ids';
import { localToday } from '../day';
import { numberOf } from '../number';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';
import { useSave } from '../useSave';
import { Named, useStamp } from './PersonHistory';
import { staffPathFor } from './personPaths';

/** A figure in thousandths as the language writes it in units: 10000 is 10. */
export const unitsOf = (thousandths: number, language: string) =>
  numberOf(thousandths / 1000, language);
/** A count's difference with its sign: a rise says `+`, a fall carries the language's own minus. */
const signedOf = (thousandths: number, language: string) =>
  `${thousandths > 0 ? '+' : ''}${unitsOf(thousandths, language)}`;

/** What a count asks of the page that holds it: counted in thousandths; the answer says whether it was
 * kept, met a figure that moved meanwhile (the page then holds the new one) or failed. */
export type CountAnswer = 'counted' | 'moved' | 'failed';
/** What goods received ask of the page that holds them: the same three answers, said by what was done, and
 * `unsure` where no answer came, so the goods may be in already (the page has read the figures again). */
export type ReceiveAnswer = 'received' | 'moved' | 'failed' | 'unsure';

/** Whether a call ended with no answer that says nothing was done: none at all, or the server's own fault. */
const answerLost = (error: unknown) =>
  !(error instanceof ApiError) || error.status === null || error.status >= 500;

/**
 * A product's two figures, the one in the warehouse and the one held for orders, the button that counts what
 * is on the shelf, the button that takes goods in and the changes of the last days, each naming what moved the figures, who and when. The
 * count is typed in units over the figures as the page read them: a figure that moved meanwhile says so and
 * shows the new one, and what was typed stays for the next press. Nothing is worked out here: the figures
 * and the lines are the server's, and a shortage is shown as it is, a figure below zero too. `reply` is none
 * while it is read, and `'failed'` where the read failed. `opened`, `typed` and `said` begin the box open,
 * with its text and with its message, for the gallery's states.
 */
export function ProductStock({
  reply,
  unit,
  canCount,
  onCount,
  onReceive,
  opened = false,
  receiving = false,
  typed = '',
  said = null,
  user,
}: {
  /** Who reads: who made a change is a link to their page for whoever may open staff; left out, words. */
  user?: PageProps['user'];
  reply: StockReply | 'failed' | null;
  unit: string;
  canCount: boolean;
  onCount: (thousandths: number, version: string) => Promise<CountAnswer>;
  /** `act` is this press's own id, the same while what is typed stays. */
  onReceive: (thousandths: number, version: string, act: string) => Promise<ReceiveAnswer>;
  opened?: boolean;
  /** Begin with the box of goods received open, not the count's. */
  receiving?: boolean;
  typed?: string;
  said?: 'moved' | 'failed' | 'unsure' | null;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const [open, setOpen] = useState<'count' | 'receive' | null>(
    receiving ? 'receive' : opened ? 'count' : null,
  );
  const [text, setText] = useState(typed);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<'moved' | 'failed' | 'unsure' | null>(said);
  const [act, setAct] = useState(newId);
  const stamp = useStamp(localToday());
  const phone = usePhone();
  if (reply === null) return <Text {...TYPE.caption}>{t('lists.stock.reading')}</Text>;
  if (reply === 'failed') {
    return (
      <FormMessage kind="error" standing>
        {t('lists.stock.readFailed')}
      </FormMessage>
    );
  }
  const read = readNumberText(text, language, { minus: false, decimals: 3 });
  const counted = read.kind === 'bad' ? null : read.kind === 'none' ? null : read.value;
  const thousandths = counted === null ? null : Math.round(counted * 1000);
  // Goods received are above 0; a count may be 0.
  const fits =
    thousandths !== null && thousandths <= STOCK_MAX && (open === 'count' || thousandths > 0);
  const close = () => {
    setOpen(null);
    setText('');
    setTried(false);
    setMessage(null);
    setAct(newId());
  };
  const press = async () => {
    setTried(true);
    if (!fits) return;
    setBusy(true);
    const answer =
      open === 'receive'
        ? await onReceive(thousandths, reply.version, act)
        : await onCount(thousandths, reply.version);
    setBusy(false);
    if (answer === 'counted' || answer === 'received') close();
    else setMessage(answer);
  };
  // The small labels are capitals from 768 and plain words on a phone, as every field's label is.
  const labelLook = phone ? TYPE.fieldLabelPhone : TYPE.fieldLabel;
  const figure = (label: string, value: number) => (
    <Stack gap={2}>
      <Text {...labelLook}>{label}</Text>
      <Text
        {...TYPE.bodyStrong}
        // A figure below zero (more went out than was counted) is in the danger tone, its minus kept.
        c={value < 0 ? TONES.danger : undefined}
        data-testid="stock-figure"
      >
        {`${unitsOf(value, language)} ${unit}`}
      </Text>
    </Stack>
  );
  /** What a change did, said by what moved: a count says what was counted (and, where the figure changed, by how much); goods out, back or held say how many and the figure now, and the held figure too where it moved in the same press. */
  const changeOf = (line: StockLine) => {
    const now = unitsOf(line.handNow, language);
    if (line.cause.kind === 'received') {
      return t('lists.stock.lineReceived', { n: unitsOf(line.hand, language), now });
    }
    if (line.cause.kind === 'return') {
      return t('lists.stock.lineReturned', { n: unitsOf(line.hand, language), now });
    }
    if (line.cause.kind === 'count') {
      return line.hand === 0
        ? t('lists.stock.lineSame', { now })
        : t('lists.stock.lineCounted', { now, diff: signedOf(line.hand, language) });
    }
    const heldNow = unitsOf(line.heldNow, language);
    if (line.hand === 0) {
      return t(line.held > 0 ? 'lists.stock.lineHeldMore' : 'lists.stock.lineHeldLess', {
        n: unitsOf(Math.abs(line.held), language),
        now: heldNow,
      });
    }
    const goods = t(line.hand < 0 ? 'lists.stock.lineOut' : 'lists.stock.lineBack', {
      n: unitsOf(Math.abs(line.hand), language),
      now,
    });
    return line.held === 0 ? goods : `${goods}, ${t('lists.stock.lineHeldNow', { now: heldNow })}`;
  };
  /** A change as a row of the history list: what it did in words, the order that moved it (its code a link where the person may open orders), who and when, under the day's grey heading. */
  const rowOf = (line: StockLine, at: number): ActLine => {
    const { day, time } = stamp(new Date(line.at).toISOString());
    const order = line.cause.kind === 'order' || line.cause.kind === 'return';
    // An order is named (its number and page) to one who may open orders, else only that it was one.
    const named = 'number' in line.cause ? line.cause : null;
    const number = named === null ? null : String(named.number);
    const to = named === null ? undefined : `/orders/${String(named.id)}`;
    return {
      id: `${line.id}-${at}`,
      kind: order ? 'order' : 'product',
      title: changeOf(line),
      object: (
        <>
          {number !== null ? (
            <RecordCode code={number} to={to} />
          ) : order ? (
            <Text {...TYPE.caption}>{t('lists.stock.byOrderHidden')}</Text>
          ) : null}
          <Named
            word={t('history.byWho')}
            name={line.by.name}
            to={user && line.by.id !== null ? staffPathFor(user, line.by.id) : undefined}
          />
        </>
      ),
      at: time,
      day,
      to,
    };
  };
  /** The orders that hold the goods, newest first, each with its part (the order's code a link where the person may open orders); what the held figure holds beyond them, from before the orders were kept, last. */
  const heldRows = () => {
    const quantity = (held: number) => `${unitsOf(held, language)} ${unit}`;
    const earlier = reply.held - reply.holds.reduce((sum, one) => sum + one.held, 0);
    const rows = reply.holds.map((one, at) =>
      'number' in one ? (
        <Group key={String(one.id)} gap={0} wrap="nowrap">
          <RecordCode code={one.number} to={`/orders/${String(one.id)}`} onPhone />
          <Text {...TYPE.body}>{`: ${quantity(one.held)}`}</Text>
        </Group>
      ) : (
        <Text key={at} {...TYPE.body}>
          {t('lists.stock.heldOrder', {
            number: t('lists.stock.heldAnOrder'),
            quantity: quantity(one.held),
          })}
        </Text>
      ),
    );
    if (earlier !== 0) {
      rows.push(
        <Text key="earlier" {...TYPE.body}>
          {t('lists.stock.heldOrder', {
            number: t('lists.stock.heldEarlier'),
            quantity: quantity(earlier),
          })}
        </Text>,
      );
    }
    return rows;
  };
  return (
    <Stack gap="sm">
      <Group gap="xl" align="flex-start">
        {figure(t('lists.stock.hand'), reply.hand)}
        {figure(t('lists.stock.held'), reply.held)}
      </Group>
      {reply.held !== 0 ? (
        <Stack gap={2} data-testid="stock-holds">
          <Text {...labelLook}>{t('lists.stock.heldFor')}</Text>
          {heldRows()}
        </Stack>
      ) : null}
      {canCount && !open ? (
        <Group gap="xs">
          <ActionButton meaning="other" onClick={() => setOpen('count')}>
            {t('lists.stock.count')}
          </ActionButton>
          <ActionButton meaning="other" onClick={() => setOpen('receive')}>
            {t('lists.stock.receive')}
          </ActionButton>
        </Group>
      ) : null}
      {open ? (
        <Stack gap="xs">
          <TextInput
            label={t(open === 'receive' ? 'lists.stock.receiveBox' : 'lists.stock.counted', {
              unit,
            })}
            inputMode="decimal"
            autoComplete="off"
            // the box alone is 180 wide; the label, the line under it and the error take the card's width
            styles={{ wrapper: { width: 180 } }}
            inputWrapperOrder={['label', 'input', 'description', 'error']}
            description={
              open === 'count' && reply.held > 0
                ? t('lists.stock.heldLine', { held: unitsOf(reply.held, language), unit })
                : undefined
            }
            value={text}
            error={
              tried && !fits
                ? t(open === 'receive' ? 'lists.stock.receiveBad' : 'lists.stock.bad')
                : undefined
            }
            onChange={(event) => {
              setText(event.currentTarget.value);
              setAct(newId());
            }}
          />
          {message === 'moved' ? (
            <FormMessage kind="warning" standing>
              {t('lists.stock.moved', { value: unitsOf(reply.hand, language), unit })}
            </FormMessage>
          ) : null}
          {message === 'unsure' ? (
            <FormMessage kind="warning" standing>
              {t('lists.stock.receiveUnsure')}
            </FormMessage>
          ) : null}
          {message === 'failed' ? (
            <FormMessage kind="error" standing>
              {t(open === 'receive' ? 'lists.stock.receiveFailed' : 'lists.stock.countFailed')}
            </FormMessage>
          ) : null}
          <Group gap="xs">
            <ActionButton meaning="quiet" onClick={close}>
              {t('lists.stock.cancel')}
            </ActionButton>
            <ActionButton meaning="main" busy={busy} onClick={() => void press()}>
              {t(open === 'receive' ? 'lists.stock.receiveSave' : 'lists.stock.save')}
            </ActionButton>
          </Group>
        </Stack>
      ) : null}
      {reply.moves.length === 0 ? (
        <Text {...TYPE.caption}>{t('lists.stock.noChanges')}</Text>
      ) : (
        <Stack gap="xs" data-testid="stock-changes">
          <Text {...labelLook}>{t('lists.stock.changes')}</Text>
          <ActList acts={reply.moves.map(rowOf)} />
        </Stack>
      )}
    </Stack>
  );
}

/**
 * The stock card's figures for one product, read from the back end when the page opens: where it is
 * counted the box answers a count over the version read, a conflict puts the new figures into the card.
 */
export function ProductStockOf({ page, id, unit }: { page: PageProps; id: string; unit: string }) {
  const { api, user } = page;
  const loaded = useLoad(['product-stock', id], () => api.getStock(id), page);
  const canCount = user.root || user.permissions['products.canEdit'] === true;
  const reply =
    loaded.status === 'ready' ? loaded.data : loaded.status === 'failed' ? 'failed' : null;
  const write = useSave<null>(page);
  const count = async (thousandths: number, version: string): Promise<CountAnswer> => {
    const done = await write.run(async () => {
      const answer = await api.countStock(id, { counted: thousandths, version });
      if (answer.kind === 'counted') {
        loaded.put(answer.reply);
        return { kind: 'counted' as const };
      }
      // The conflict's own figures are drawn first; the read that follows may fail and leave them.
      loaded.put({
        ...answer.current,
        moves: (reply as StockReply).moves,
        holds: (reply as StockReply).holds,
      });
      await loaded.check();
      return { kind: 'moved' as const };
    });
    return done?.kind ?? 'failed';
  };
  const receive = async (
    thousandths: number,
    version: string,
    act: string,
  ): Promise<ReceiveAnswer> => {
    const done = await write.run(async () => {
      let answer;
      try {
        answer = await api.receiveStock(id, { id: act, received: thousandths, version });
      } catch (error) {
        if (!answerLost(error)) throw error;
        await loaded.check();
        return { kind: 'unsure' as const };
      }
      if (answer.kind === 'received') {
        loaded.put(answer.reply);
        return { kind: 'received' as const };
      }
      loaded.put({
        ...answer.current,
        moves: (reply as StockReply).moves,
        holds: (reply as StockReply).holds,
      });
      await loaded.check();
      return { kind: 'moved' as const };
    });
    return done?.kind ?? 'failed';
  };
  return (
    <ProductStock
      user={user}
      reply={reply}
      unit={unit}
      canCount={canCount}
      onCount={count}
      onReceive={receive}
    />
  );
}
