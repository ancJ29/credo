import { PasswordInput } from '@mantine/core';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** The app’s one password box: what is typed is hidden until its eye is pressed, and the eye is named in the person’s language. Every other prop is the box’s own input’s. Mantine’s `PasswordInput` is imported nowhere else (the theme aside). */
export function PasswordBox({
  label,
  description,
  leftSection,
  door,
  ...input
}: {
  label: string;
  description?: string;
  leftSection?: ReactNode;
  /** That the box stands on a door's card, a step taller, as the door's other boxes do. */
  door?: boolean;
} & Pick<
  ComponentPropsWithoutRef<'input'>,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'placeholder'
  | 'autoComplete'
  | 'required'
  | 'disabled'
  | 'readOnly'
> & {
    error?: string;
    withAsterisk?: boolean;
  }) {
  const { t } = useTranslation();
  return (
    <PasswordInput
      {...input}
      label={label}
      description={description}
      leftSection={leftSection}
      size={door ? 'md' : undefined}
      visibilityToggleButtonProps={{ 'aria-label': t('auth.showPassword') }}
    />
  );
}
