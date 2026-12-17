import { CopyButton, Text, UnstyledButton } from '@mantine/core';
import { PRESS, PRESS_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** See its gallery entry. */
export function BuildVersion({
  value,
  label,
  copied,
}: {
  value: string;
  label: string;
  copied: string;
}) {
  const press = useMatches(null, PRESS_QUERY);
  return (
    <CopyButton value={value}>
      {({ copied: done, copy }) => (
        <UnstyledButton
          onClick={copy}
          style={{
            display: 'flex',
            alignItems: 'center',
            width: '100%',
            padding: '0.25rem 1rem',
            ...(press ? { minHeight: PRESS } : {}),
          }}
        >
          <Text size="xs" c="dimmed">
            {done ? copied : label}
          </Text>
        </UnstyledButton>
      )}
    </CopyButton>
  );
}
