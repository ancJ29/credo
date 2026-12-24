import { PasswordInput } from '@mantine/core';
import type { ChangeEventHandler, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** See its gallery entry. */
export function PasswordBox({
  door,
  ...input
}: {
  label: string;
  description?: string;
  error?: string;
  leftSection?: ReactNode;
  door?: boolean;
  withAsterisk?: boolean;
  value?: string;
  defaultValue?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <PasswordInput
      {...input}
      size={door ? 'md' : undefined}
      visibilityToggleButtonProps={{ 'aria-label': t('auth.showPassword') }}
    />
  );
}
