import { Alert, Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TONES } from '../../design-system/tokens';

/** A message to the person, by its kind: its colour and spoken role follow the kind, and a standing note from the page load is spoken as a note. Given `onClose`, a cross at its end closes it, and that is all the cross does. */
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
