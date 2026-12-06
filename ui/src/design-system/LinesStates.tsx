import { useTranslation } from 'react-i18next';
import { RecordLines, type RecordLine } from '../components/organisms/RecordLines';
import { numberOf, priceOf, useMoney } from '../number';
import { contractOf } from './Contract';
import { SAMPLES, useLanguage } from './samples';

/** The gallery's sample goods as a record's lines: each priced by its quantity, in a unit of the language, and their total. */
export function useSampleLines(): { lines: RecordLine[]; total: number } {
  const { t } = useTranslation();
  const language = useLanguage();
  const money = useMoney();
  const unit = language === 'vi' ? 'thùng' : 'box';
  const lines = SAMPLES[language].lines.map((line) => {
    const price = line.amount / line.quantity;
    const quantity = numberOf(line.quantity, language);
    return {
      key: line.name,
      name: line.name,
      unit,
      price: priceOf(price, language),
      quantity,
      amount: priceOf(line.amount, language),
      each: t('orders.lineEach', { quantity, unit, price: money(price) }),
      sum: money(line.amount),
    };
  });
  return { lines, total: SAMPLES[language].lines.reduce((sum, line) => sum + line.amount, 0) };
}

/** A record's goods drawn by the part itself, with the sample's lines. */
export function RecordLinesSample() {
  const { t } = useTranslation();
  const money = useMoney();
  const { lines, total } = useSampleLines();
  return (
    <div style={{ width: 640, maxWidth: '100%' }}>
      <RecordLines
        headings={{
          product: t('orders.product'),
          unit: t('orders.unit'),
          price: t('orders.price'),
          quantity: t('orders.quantity'),
          amount: t('orders.amount'),
        }}
        lines={lines}
        total={{ label: t('orders.total'), amount: money(total) }}
      />
    </div>
  );
}

/** The goods as a table from 768 and as rows on a phone. */
export const LinesStates = contractOf('RecordLines')!.states.map(({ name }) => ({
  name,
  node: <RecordLinesSample />,
  ...(name === 'On a phone' ? { phone: true as const } : { pc: true as const }),
}));
