import { normalisePhone, phoneIsValid, phoneTyped } from '@credo/shared';
import { TextInput } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** See its gallery entry. */
export function PhoneInput({
  label,
  value,
  onChange,
  showError,
  description,
  required,
  leftSection,
  error,
}: {
  label: string;
  value: string;
  onChange: (digits: string) => void;
  showError?: boolean;
  description?: string;
  required?: boolean;
  leftSection?: ReactNode;
  error?: string;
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
      error={error ?? (refused && (left || showError) ? t('phone.invalid') : undefined)}
    />
  );
}
