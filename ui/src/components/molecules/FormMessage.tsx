import { Alert, Stack } from '@mantine/core';
import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TONES } from '../../design-system/tokens';

/** How long a fold takes to open round a message that opened it, before the message is where it will stay. */
const OPENED_MS = 250;

/** See its gallery entry. */
export function FormMessage({
  kind,
  title,
  standing,
  act,
  onClose,
  reveal,
  children,
}: {
  kind: 'error' | 'warning' | 'success' | 'info' | 'saved';
  title?: string;
  standing?: boolean;
  act?: ReactNode;
  onClose?: () => void;
  /** Brought into view as it appears: what a press came to, which may stand far from the press. A count of refused presses brings it again as it rises. */
  reveal?: boolean | number;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reveal) return;
    const bring = () => ref.current?.scrollIntoView?.({ block: 'center' });
    bring();
    // A fold this message opens is still opening at the first try.
    const timer = setTimeout(bring, OPENED_MS);
    return () => clearTimeout(timer);
  }, [reveal]);
  const tone = kind === 'saved' ? 'success' : kind === 'error' ? 'danger' : kind;
  const role = standing ? 'note' : kind === 'error' || kind === 'warning' ? 'alert' : 'status';
  return (
    <Alert
      ref={ref}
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
