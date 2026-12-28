import { Input, InputBase, type InputBaseProps } from '@mantine/core';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

/** A phone's date box: drawn as a box and pressed, never an input, so no keyboard opens. With `onClear` it has the ✕ that
 * empties it without opening. `readOnly` opens nothing. */
export function DayPress({
  shown,
  placeholder,
  onOpen,
  onClear,
  readOnly,
  boxRef,
  ...box
}: InputBaseProps & {
  id?: string | undefined;
  'aria-label'?: string | undefined;
  /** The value as the box writes it; empty, the placeholder stands. */
  shown: string;
  placeholder?: string | undefined;
  onOpen: () => void;
  onClear?: (() => void) | undefined;
  readOnly?: boolean | undefined;
  boxRef: Ref<HTMLButtonElement>;
}) {
  const { t } = useTranslation();
  return (
    <InputBase
      {...box}
      component="button"
      type="button"
      ref={boxRef}
      pointer={!readOnly && !box.disabled}
      onClick={readOnly ? undefined : onOpen}
      rightSection={
        onClear ? (
          <Input.ClearButton aria-label={t('fields.dayClear')} onClick={onClear} />
        ) : undefined
      }
      rightSectionPointerEvents="all"
    >
      {shown || <Input.Placeholder>{placeholder}</Input.Placeholder>}
    </InputBase>
  );
}
