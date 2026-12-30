import { MESSAGE_MAX, type OrderDoc } from '@credo/shared';
import { Group, Stack, Textarea } from '@mantine/core';
import { IconClipboard } from '@tabler/icons-react';
import { type ReactNode, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { FormMessage } from '../components/molecules/FormMessage';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';

/** The switch "no products" and the box of what the customer sent, as the order form holds them. Offered where the
 * company takes such orders, or the order already is one or holds a message: everyone else's form is as it was. */
export function useOrderMessage(
  page: PageProps,
  doc: OrderDoc | null,
  start: { noLines: boolean; message: string },
) {
  const [noLines, setNoLines] = useState(start.noLines);
  const [message, setMessage] = useState(start.message);
  const offered =
    page.byMessage === true ||
    doc?.record.lines.length === 0 ||
    doc?.record.message !== undefined ||
    start.noLines ||
    start.message !== '';
  return { noLines, setNoLines, message, setMessage, offered };
}

/** What a message holds, as the grey line of its fold and the last stage say it: its lines; none for none. */
export function heldMessage(t: TFunction, message: string) {
  if (message.trim() === '') return undefined;
  const count = message.trim().split('\n').length;
  return t(count === 1 ? 'orders.messageLinesOne' : 'orders.messageLines', { count });
}

/** The box the customer's words are typed or pasted into, with the press that reads the clipboard where the browser has
 * one to read (a secure page alone). */
export function MessageBox({
  message,
  onMessage,
  labelled,
}: {
  message: string;
  onMessage: (text: string) => void;
  /** The box says its own name; in a fold the fold's title does. */
  labelled: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const box = useRef<HTMLTextAreaElement>(null);
  const [said, setSaid] = useState<'orders.pasteDenied' | 'orders.pasteNothing' | null>(null);
  /** A text goes into the box at the cursor, over what is chosen in it. */
  const paste = () => {
    setSaid(null);
    // the read is asked at once in the press: a browser gives the clipboard to a press alone
    navigator.clipboard
      .read()
      .then(async (items) => {
        const item = items.find(({ types }) => types.includes('text/plain'));
        const text = item ? await (await item.getType('text/plain')).text() : '';
        const node = box.current!;
        if (text === '') return setSaid('orders.pasteNothing');
        const next =
          node.value.slice(0, node.selectionStart) + text + node.value.slice(node.selectionEnd);
        onMessage(next.slice(0, MESSAGE_MAX));
      })
      .catch((error: unknown) =>
        setSaid(
          (error as Error).name === 'NotAllowedError'
            ? 'orders.pasteDenied'
            : 'orders.pasteNothing',
        ),
      );
  };
  return (
    <Stack gap="xs">
      <Textarea
        ref={box}
        label={labelled ? t('orders.message') : undefined}
        aria-label={labelled ? undefined : t('orders.message')}
        placeholder={t('orders.messageBox')}
        autosize
        minRows={6}
        maxRows={12}
        maxLength={MESSAGE_MAX}
        value={message}
        onChange={(event) => onMessage(event.currentTarget.value)}
      />
      {typeof navigator.clipboard?.read === 'function' && (
        <Group>
          <ActionButton
            meaning="other"
            wide={phone}
            icon={<IconClipboard size={ICON_SIZES.button} />}
            onClick={paste}
          >
            {t('orders.paste')}
          </ActionButton>
        </Group>
      )}
      {said && <FormMessage kind="warning">{t(said)}</FormMessage>}
    </Stack>
  );
}

/** The products' part of the order form: the switch at its top and, on, the message in the place of the boxes
 * (`children`), which keep what was typed; off, the boxes and the message in a closed fold under them. */
export function OrderMessageBoxes({
  state,
  children,
}: {
  state: ReturnType<typeof useOrderMessage>;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { noLines, setNoLines, message, setMessage, offered } = state;
  if (!offered) return children;
  return (
    <Stack gap="md">
      <SettingSwitch
        label={t('orders.noProducts')}
        start={phone}
        checked={noLines}
        onChange={setNoLines}
      />
      {noLines ? (
        <MessageBox message={message} onMessage={setMessage} labelled />
      ) : (
        <>
          {children}
          <Fold
            title={t('orders.message')}
            titleProps={TYPE.rowTitle}
            line={heldMessage(t, message)}
          >
            <MessageBox message={message} onMessage={setMessage} labelled={false} />
          </Fold>
        </>
      )}
    </Stack>
  );
}
