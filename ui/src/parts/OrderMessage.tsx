import type { OrderMessage as Message } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { TYPE } from '../design-system/tokens';
import { usePhone } from '../usePhone';
import classes from './OrderMessage.module.css';

/** The most lines of a message drawn before the press that shows the rest. */
const TEXT_LINES = 12;

/** What the customer sent: their words whole, with their line breaks. `whole` draws all of them at once; else what runs
 * past `TEXT_LINES` lines is behind a press. */
export function MessageContent({ message, whole = false }: { message: Message; whole?: boolean }) {
  const { t } = useTranslation();
  const box = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(whole);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const node = box.current!;
    // measured as its size changes: a tab or a fold that is closed has no size until it opens
    const watch = new ResizeObserver(() => setCut(node.scrollHeight > node.clientHeight));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  return (
    <Stack gap="xs" align="flex-start">
      <Text ref={box} className={classes.text} lineClamp={open ? undefined : TEXT_LINES}>
        {message.text}
      </Text>
      {cut && !open && (
        <ActionButton meaning="quiet" onClick={() => setOpen(true)}>
          {t('orders.messageAll')}
        </ActionButton>
      )}
    </Stack>
  );
}

/** Where an order's or a delivery note's goods are read. With lines: the goods (`children`) and, where the customer sent
 * something, that in a closed fold. With none: the words that say so, what was sent and the press that types the
 * products, where the reader may. */
export function OrderMessage({
  count,
  message,
  whole,
  onType,
  children,
}: {
  /** How many lines the record holds. */
  count: number;
  message: Message | undefined;
  whole?: boolean;
  /** Types the products of an order that has none; left out, no press. */
  onType?: (() => void) | undefined;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  if (count > 0) {
    return (
      <>
        {children}
        {message && (
          <Fold title={t('orders.message')} titleProps={TYPE.rowTitle}>
            <MessageContent message={message} whole={whole} />
          </Fold>
        )}
      </>
    );
  }
  return (
    <Stack gap="sm">
      <Text {...TYPE.caption}>{t('orders.noProducts')}</Text>
      {message && <MessageContent message={message} whole={whole} />}
      {onType && (
        <Group>
          <ActionButton meaning="other" wide={phone} onClick={onType}>
            {t('orders.typeProducts')}
          </ActionButton>
        </Group>
      )}
    </Stack>
  );
}
