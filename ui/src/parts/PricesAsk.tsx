import { Radio, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { Dialog } from '../components/organisms/Dialog';

/** The question put to whoever may change the settings while the company has not said whether it manages selling prices: two choices and a foot. The answer is saved by `onChoose` (true when it was kept); the window closes when the page stops asking. */
export function PricesAsk({
  onChoose,
  onClose,
}: {
  onChoose: (on: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<'yes' | 'no' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function carry() {
    if (choice === null) return;
    setBusy(true);
    setFailed(false);
    const kept = await onChoose(choice === 'yes');
    setBusy(false);
    setFailed(!kept);
  }
  const card = (value: 'yes' | 'no', text: string) => (
    <ChoiceCard key={value} value={value} on={choice === value}>
      {text}
    </ChoiceCard>
  );
  return (
    <Dialog
      opened
      sheet
      onClose={onClose}
      title={t('settings.prices.askTitle')}
      problem={failed ? t('settings.prices.askFailed') : undefined}
      acts={{
        main: {
          label: t('settings.prices.askContinue'),
          onClick: () => void carry(),
          busy,
          disabled: choice === null,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Radio.Group
        aria-label={t('settings.prices.askTitle')}
        value={choice}
        onChange={(value) => setChoice(value === 'yes' ? 'yes' : 'no')}
      >
        <Stack gap={6}>
          {card('yes', t('settings.prices.askYes'))}
          {card('no', t('settings.prices.askNo'))}
        </Stack>
      </Radio.Group>
    </Dialog>
  );
}
