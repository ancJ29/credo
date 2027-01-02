import {
  type Language,
  type OrderDoc,
  type ShortAnswer as Answer,
  hereOf,
  withoutShort,
} from '@credo/shared';
import { Radio, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { useFlow, useStatusWords } from '../flow';
import { shortByProduct, unitsShort } from '../goodsCount';
import { piecesOf } from '../orderGoods';
import { useMoney } from '../number';
import type { PageProps } from '../page';
import type { Outcome } from '../useSave';
import { StepSays } from './StepSays';

/** The customer's answer to what is short of an order, in a sheet: what can be done with it, one of them chosen before
 * the one press takes it. A sheet opened to change an answer has the one given marked. */
export function ShortSheet({
  page,
  doc,
  answers,
  prices,
  busy,
  outcome,
  onAnswer,
  onTheirs,
  onClose,
}: {
  page: PageProps;
  doc: OrderDoc;
  /** The answers this person may give now. */
  answers: readonly Answer[];
  /** The reader sees prices: going without the rest says the new total. */
  prices: boolean;
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  onAnswer: (answer: Answer) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const flow = useFlow(page);
  const words = useStatusWords(page);
  const money = useMoney();
  const { record: order } = doc;
  const [chosen, setChosen] = useState<Answer | undefined>(order.count?.answer);
  const picked = chosen !== undefined && answers.includes(chosen) ? chosen : undefined;
  const short = shortByProduct(flow, order);
  const there = piecesOf(hereOf(flow, order), language);
  const missing = piecesOf(unitsShort(order.lines, short), language);
  const total = answers.includes('drop') ? withoutShort(flow, order).total : undefined;
  const label = (answer: Answer) =>
    answer === 'part'
      ? t('orders.answerPart', { sum: there })
      : t(answer === 'wait' ? 'orders.answerWait' : 'orders.answerDrop');
  const line = (answer: Answer) => {
    if (answer === 'part') return t('orders.answerPartLine', { sum: missing });
    if (answer === 'wait') {
      return t('orders.answerWaitLine', { step: words.named('order', flow.kinds['order'].rest!) });
    }
    const left = t('orders.answerDropLine', { sum: there });
    return prices && total !== undefined ? `${left} · ${money(total)}` : left;
  };
  return (
    <Dialog
      opened
      sheet
      quiet
      onClose={onClose}
      title={t('orders.shortSum', { sum: missing })}
      subject={t('orders.sendSubject', { number: order.number, name: order.customer.name })}
      acts={{
        main: {
          label: picked ? label(picked) : t('orders.shortChoose'),
          disabled: picked === undefined,
          busy,
          onClick: () => onAnswer(picked!),
        },
      }}
    >
      <Radio.Group
        aria-label={t('orders.shortChoose')}
        value={picked ?? ''}
        onChange={(value) => setChosen(value as Answer)}
      >
        <Stack gap="sm">
          {answers.map((answer) => (
            <Radio key={answer} value={answer} label={label(answer)} description={line(answer)} />
          ))}
        </Stack>
      </Radio.Group>
      <StepSays
        save={{ outcome }}
        failed={t('orders.stepFailed')}
        forbidden={t('orders.pressForbidden')}
        onTheirs={onTheirs}
      />
    </Dialog>
  );
}
