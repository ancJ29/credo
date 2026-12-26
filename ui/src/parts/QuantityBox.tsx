import { Input, TextInput } from '@mantine/core';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { WIDTHS } from '../design-system/tokens';

/** The order form's quantity box: text, since a quantity may hold a part (2,5), with the phone's
 * number keys and the mark. The text is the person's own; the form writes it anew only as the box
 * is left. `bad` says under the box that the text is no quantity. */
export function QuantityBox({
  text,
  onText,
  onLeave,
  onEnter,
  bad,
  inputRef,
}: {
  text: string;
  onText: (text: string) => void;
  onLeave: () => void;
  onEnter: () => void;
  bad: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const { t } = useTranslation();
  return (
    <TextInput
      ref={inputRef}
      label={t('orders.quantity')}
      inputMode="decimal"
      autoComplete="off"
      w={WIDTHS.quantity}
      placeholder="1"
      value={text}
      error={bad}
      onChange={(event) => onText(event.currentTarget.value)}
      onFocus={onEnter}
      onBlur={onLeave}
    />
  );
}

/** A wrong quantity's words, as any box's error is drawn, under the whole line the box stands on: inside the box they would push its neighbours out of line. */
export function QuantitySays() {
  const { t } = useTranslation();
  return <Input.Wrapper error={t('orders.quantityBad')} />;
}
