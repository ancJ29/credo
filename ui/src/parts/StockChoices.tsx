import type { Language, Line } from '@credo/shared';
import { Radio, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { TYPE } from '../design-system/tokens';
import { FormMessage } from '../components/molecules/FormMessage';

type Stock = NonNullable<Line['stock']>;

/** The choice that holds no goods, among the steps' keys (a step's key starts with a letter). */
const NONE = '-';

/**
 * Whether orders hold goods and take them out of the stock, and at which two moments: from the confirm, from
 * a step of the shop's own or never held; out as the goods leave the shop, where the line records it, or as the
 * customer has them. Each change is handed over at once.
 */
export function StockChoices({
  line,
  busy,
  problem,
  onChange,
}: {
  line: Line;
  busy?: boolean;
  problem?: string;
  /** The line's `stock` as chosen; none, orders touch no goods. */
  onChange: (stock: Stock | undefined) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { stock } = line;
  const [switched, setSwitched] = useState(false);
  const button = line.confirmed?.act?.[language] ?? t('orders.confirmAlone');
  const holds = [
    { value: 'confirmed', words: t('flow.stock.atConfirm', { button }) },
    ...line.steps.map(({ key, word }) => ({
      value: key,
      words: t('flow.stock.atStep', { name: word[language] }),
    })),
    { value: NONE, words: t('flow.stock.never') },
  ];
  const outs = [
    ...(line.left ? [{ value: 'left', words: t('flow.stock.atLeft') }] : []),
    { value: 'delivered', words: t('flow.stock.atDelivered') },
  ];
  const choice = (
    label: string,
    value: string,
    options: { value: string; words: string }[],
    picked: (value: string) => void,
  ) => (
    <Radio.Group label={label} value={value} onChange={picked}>
      <Stack gap="xs" mt="xs">
        {options.map((one) => (
          <ChoiceCard key={one.value} value={one.value} on={one.value === value} disabled={busy}>
            {one.words}
          </ChoiceCard>
        ))}
      </Stack>
    </Radio.Group>
  );

  return (
    <SettingsSection split>
      <Stack gap="md">
        <SettingSwitch
          label={t('flow.stock.switch')}
          start
          checked={!!stock}
          onChange={(on) => {
            setSwitched(true);
            onChange(on ? { hold: 'confirmed', out: line.left ? 'left' : 'delivered' } : undefined);
          }}
        />
        {stock &&
          choice(t('flow.stock.hold'), stock.hold ?? NONE, holds, (hold) =>
            onChange({ ...stock, hold: hold === NONE ? null : hold }),
          )}
        {stock &&
          choice(t('flow.stock.out'), stock.out, outs, (out) =>
            onChange({ ...stock, out: out as Stock['out'] }),
          )}
        {(stock || switched) && (
          <Text {...TYPE.caption}>{t(stock ? 'flow.stock.on' : 'flow.stock.off')}</Text>
        )}
        {problem !== undefined && <FormMessage kind="error">{problem}</FormMessage>}
      </Stack>
    </SettingsSection>
  );
}
