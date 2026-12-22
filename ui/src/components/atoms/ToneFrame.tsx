import type { FlowColour } from '@credo/shared';
import type { CSSProperties, ReactNode } from 'react';
import { flowTone } from '../../design-system/tokens';

/** A box in a status colour's three values (`--tone-bg`, `--tone-edge`, `--tone-ink`), which the stylesheet of the `className` given reads; given none, or a name that is not a colour, it sets none and the stylesheet's own fallback shows; its `data` marks are kept on the box for a reader of the page. */
export function ToneFrame({
  tone,
  className,
  role,
  data,
  children,
}: {
  tone?: FlowColour;
  className?: string;
  role?: 'status' | 'note';
  data?: Record<`data-${string}`, string>;
  children: ReactNode;
}) {
  const values = tone === undefined ? undefined : flowTone(tone);
  const style =
    values === undefined
      ? undefined
      : ({
          '--tone-bg': values.tint,
          '--tone-edge': values.border,
          '--tone-ink': values.text,
        } as CSSProperties);
  return (
    <div className={className} style={style} role={role} {...data}>
      {children}
    </div>
  );
}
