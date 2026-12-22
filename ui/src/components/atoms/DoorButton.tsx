import { Button } from '@mantine/core';
import type { ReactNode } from 'react';
import { TOKENS } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';

/** A door's one main button: the full width of its card, in the brand's gradient with the header's words on it; given `icon`, drawn before the words at the phone's size on a phone; given `wrap`, its words break onto more lines on a narrow phone and the button grows taller, never cut; busy shows the loader and takes no second press. */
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
  return (
    <Button
      type={submit ? 'submit' : 'button'}
      fullWidth
      size="md"
      loading={busy}
      leftSection={sized(icon)}
      style={{ background: TOKENS.doorButtonGround, color: 'var(--credo-on-header)' }}
      styles={
        wrap
          ? {
              root: { height: 'auto', minHeight: 'var(--button-height)', paddingBlock: 8 },
              label: { whiteSpace: 'normal', textAlign: 'center' },
            }
          : undefined
      }
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
