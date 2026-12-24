import type { FlowColour } from '@credo/shared';
import type { CSSProperties, ReactNode } from 'react';
import { flowTone } from '../../design-system/tokens';

/** See its gallery entry. */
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
