import { Alert, Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TONES } from '../../design-system/tokens';

/** See its gallery entry. */
export function FormMessage({
  kind,
  title,
  standing,
  act,
  onClose,
  children,
}: {
  kind: 'error' | 'warning' | 'success' | 'info' | 'saved';
  title?: string;
  standing?: boolean;
  act?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const tone = kind === 'saved' ? 'success' : kind === 'error' ? 'danger' : kind;
  const role = standing ? 'note' : kind === 'error' || kind === 'warning' ? 'alert' : 'status';
  return (
    <Alert
      color={TONES[tone]}
      role={role}
      title={title}
      w="100%"
      withCloseButton={onClose !== undefined}
      onClose={onClose}
      closeButtonLabel={t('parts.close')}
    >
      {act === undefined ? (
        children
      ) : (
        <Stack gap="xs" align="flex-start">
          {children}
          {act}
        </Stack>
      )}
    </Alert>
  );
}
