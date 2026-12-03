import { normalisePhone, phoneIsValid, phoneTyped } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The box a phone is typed in: the digits only, at most 11. A paste or an autofill is read at once, "+84" becoming 0 and every dash, space, dot or bracket dropped; "+84" typed by hand stays as typed until it is whole. A phone that is filled but not valid (from 0, 10 or 11 digits) is said under the box once it is left, or once the form was sent (`showError`); the screen refuses the save while a filled phone is not valid. */
export function PhoneInput({
  label,
  value,
  onChange,
  showError,
  description,
  required,
  readOnly,
  leftSection,
}: {
  label: string;
  value: string;
  onChange: (digits: string) => void;
  showError?: boolean;
  description?: string;
  required?: boolean;
  readOnly?: boolean;
  leftSection?: ReactNode;
}) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(false);
  // An older stored form is read as its digits.
  const shown = phoneTyped(value);
  const refused = shown !== '' && !phoneIsValid(shown);
  return (
    <TextInput
      label={label}
      description={description}
      required={required}
      readOnly={readOnly}
      leftSection={leftSection}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={shown}
      onChange={(event) => onChange(phoneTyped(event.currentTarget.value))}
      onBlur={() => {
        setLeft(true);
        // a "+" or "+8" left unfinished is not kept
        if (normalisePhone(shown) !== shown) onChange(normalisePhone(shown));
      }}
      error={refused && (left || showError) ? t('phone.invalid') : undefined}
    />
  );
}
