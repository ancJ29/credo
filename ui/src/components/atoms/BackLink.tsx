import { Anchor } from '@mantine/core';
import { IconArrowLeft, IconChevronLeft } from '@tabler/icons-react';
import type { MouseEvent } from 'react';
import { Link, useInRouterContext } from 'react-router';
import { PRESS, PRESS_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { useIconSizes } from '../../iconSizes';

const LOOK = {
  size: 'sm',
  c: 'var(--credo-brand-text)',
  style: { display: 'inline-flex', gap: 6, alignItems: 'center' },
} as const;

/** See its gallery entry. */
export function BackLink({
  href,
  children,
  onClick,
  label,
  tall,
  alone,
}: {
  href: string;
  children: string;
  onClick?: (event: MouseEvent) => void;
  label?: string;
  tall?: boolean;
  alone?: boolean;
}) {
  // Inside the app's router the address is a move within the app, never a page load; the gallery draws it outside one.
  const inApp = useInRouterContext();
  const icons = useIconSizes();
  const press = useMatches(null, PRESS_QUERY);
  const words = (
    <>
      {tall ? (
        <IconChevronLeft size={icons.bar} aria-hidden style={{ flexShrink: 0 }} />
      ) : (
        <IconArrowLeft size={icons.inline} aria-hidden />
      )}
      {tall ? <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{children}</span> : children}
    </>
  );
  const look = {
    ...LOOK,
    'aria-label': label,
    style: tall
      ? alone
        ? { ...LOOK.style, minHeight: PRESS, minWidth: 0 }
        : { ...LOOK.style, minHeight: PRESS, flexShrink: 0, maxWidth: '100%', minWidth: 0 }
      : press
        ? { ...LOOK.style, minHeight: PRESS }
        : LOOK.style,
  };
  return inApp ? (
    <Anchor component={Link} to={href} onClick={onClick} {...look}>
      {words}
    </Anchor>
  ) : (
    <Anchor href={href} onClick={onClick} {...look}>
      {words}
    </Anchor>
  );
}
