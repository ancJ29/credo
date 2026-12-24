import { Button } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, TOKENS } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';
import { useMatches } from '../../useMatches';

/** See its gallery entry. */
export function DoorButton({
  children,
  onClick,
  submit,
  busy,
  icon,
  wrap,
}: {
  children: string;
  onClick?: () => void;
  submit?: boolean;
  busy?: boolean;
  icon?: ReactNode;
  wrap?: boolean;
}) {
  const sized = useSizedIcon();
  // A phone's card leaves an icon and a long sentence too little room at the button's own size.
  const tight = useMatches(null, PHONE_QUERY) && icon !== undefined;
  return (
    <Button
      type={submit ? 'submit' : 'button'}
      fullWidth
      size="md"
      loading={busy}
      leftSection={sized(icon)}
      style={{ background: TOKENS.doorButtonGround, color: 'var(--credo-on-header)' }}
      styles={{
        root: {
          ...(wrap && { height: 'auto', minHeight: 'var(--button-height)', paddingBlock: 8 }),
          ...(tight && { paddingInline: 8 }),
        },
        // Mantine's button is one line high and clips what hangs under it.
        label: {
          lineHeight: 1.5,
          ...(tight && { fontSize: 'var(--mantine-font-size-sm)' }),
          ...(wrap && { whiteSpace: 'normal', textAlign: 'center' }),
        },
      }}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
