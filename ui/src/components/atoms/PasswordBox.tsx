import { PasswordInput, VisuallyHidden } from '@mantine/core';
import type { ChangeEventHandler, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** See its gallery entry. */
export function PasswordBox({
  door,
  rules,
  ...input
}: {
  label: string;
  description?: string;
  /** The rules a new password must meet, said with the box to a reader of the screen and not drawn. */
  rules?: string;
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
      {...(rules === undefined
        ? {}
        : {
            description: <VisuallyHidden>{rules}</VisuallyHidden>,
            // after the box and with no space of its own, so that the box is drawn as without it
            inputWrapperOrder: ['label', 'input', 'description', 'error'] as const,
            styles: input.error ? {} : { wrapper: { marginBottom: 0 } },
          })}
      size={door ? 'md' : undefined}
      visibilityToggleButtonProps={{ 'aria-label': t('auth.showPassword') }}
    />
  );
}
