import { Anchor } from '@mantine/core';
import { IconArrowLeft, IconChevronLeft } from '@tabler/icons-react';
import type { MouseEvent } from 'react';
import { Link, useInRouterContext } from 'react-router';
import { useIconSizes } from '../../useMatches';

const LOOK = {
  size: 'sm',
  c: 'var(--credo-brand-text)',
  style: { display: 'inline-flex', gap: 6, alignItems: 'center' },
} as const;

/** A link back to where its caller says: a small arrow before its words, in the brand's shade 7; a caller that gives `onClick` is told the click and may stop the move to ask first. Given `label`, a reader of the screen hears it as the link's name beside the words drawn; given `tall`, the link is a chevron and its words, 44 px to press. */
export function BackLink({
  href,
  children,
  onClick,
  label,
  tall,
}: {
  href: string;
  children: string;
  onClick?: (event: MouseEvent) => void;
  label?: string;
  tall?: boolean;
}) {
  // Inside the app's router the address is a move within the app, never a page load; the gallery draws it outside one.
  const inApp = useInRouterContext();
  const icons = useIconSizes();
  const words = (
    <>
      {tall ? (
        <IconChevronLeft size={icons.bar} aria-hidden />
      ) : (
        <IconArrowLeft size={icons.inline} aria-hidden />
      )}
      {children}
    </>
  );
  const look = {
    ...LOOK,
    'aria-label': label,
    style: tall ? { ...LOOK.style, minHeight: 44 } : LOOK.style,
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
