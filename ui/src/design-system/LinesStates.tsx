import { useTranslation } from 'react-i18next';
import { RecordLines, type RecordLine } from '../components/organisms/RecordLines';
import { numberOf, priceOf, useMoney } from '../number';
import { contractOf } from './Contract';
import { NOTHING, SAMPLES, useLanguage } from './samples';

/** The gallery's sample goods as a record's lines: each priced by its quantity, in a unit of the language, and their total. */
function useSampleLines(): { lines: RecordLine[]; total: number } {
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

/** The sample goods as a record being edited draws them: the first line's price has moved since it was saved, and every line has its removal. */
export function useEditingLines(): { lines: RecordLine[]; total: number } {
  const { t } = useTranslation();
  const { lines, total } = useSampleLines();
  return {
    total,
    lines: lines.map((line, index) => ({
      ...line,
      ...(index === 0 ? { note: t('orders.priceMoved', { price: line.price }) } : {}),
      act: {
        words: t('orders.remove'),
        label: t('orders.removeLine', { name: line.name }),
        onPress: NOTHING,
      },
    })),
  };
}

/** A record's goods drawn by the part itself, with the sample's lines. */
function RecordLinesSample({
  editing,
  rows,
  unitUnder,
  underLine,
}: {
  editing?: boolean;
  rows?: boolean;
  unitUnder?: boolean;
  underLine?: boolean;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const read = useSampleLines();
  const edited = useEditingLines();
  const { lines, total } = editing ? edited : read;
  return (
    <div style={{ width: rows || unitUnder ? 440 : 640, maxWidth: '100%' }}>
      <RecordLines
        headings={{
          product: t('orders.product'),
          unit: t('orders.unit'),
          price: t('orders.price'),
          quantity: t('orders.quantity'),
          amount: t('orders.amount'),
        }}
        lines={lines}
        rows={rows}
        unitUnder={unitUnder}
        underLine={underLine}
        strong={underLine}
        total={{ label: t('orders.total'), amount: money(total) }}
      />
    </div>
  );
}

/** The goods as a table from 768 and as rows on a phone, read and being edited (a moved price said, each line with its removal), as rows in a narrow panel from 768, and as a table in a narrow card, the unit under the name. */
export const LinesStates = contractOf('RecordLines')!.states.map(({ name }) => ({
  name,
  node: (
    <RecordLinesSample
      editing={name.startsWith('Being edited')}
      rows={name === 'In a narrow panel'}
      unitUnder={name.endsWith('in a narrow card')}
      underLine={name.startsWith('Under a tab’s line')}
    />
  ),
  ...(name.endsWith('on a phone') || name === 'On a phone'
    ? { phone: true as const }
    : { pc: true as const }),
}));
