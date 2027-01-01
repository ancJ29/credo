import { Button } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { Link, useInRouterContext } from 'react-router';
import { ICON_SIZES, PRESS, scaledPx } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';
import { IconAction } from '../atoms/IconAction';

/** See its gallery entry. */
export function AddAct({
  label,
  short,
  to,
  onClick,
}: {
  label: string;
  short?: string;
  to?: string;
  onClick?: () => void;
}) {
  const sized = useSizedIcon();
  // Inside the app’s router an address is a move within the app; the gallery draws it outside one, where it is a plain link.
  const inApp = useInRouterContext();
  if (short === undefined)
    return (
      <IconAction
        accent
        to={to}
        onClick={onClick}
        label={label}
        icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
      />
    );
  const shared = {
    'aria-label': label,
    leftSection: sized(<IconPlus size={ICON_SIZES.button} aria-hidden />),
    fw: 600,
    style: {
      '--button-height': PRESS,
      '--button-fz': scaledPx(15),
      '--button-padding-x': scaledPx(14),
    },
  } as const;
  if (to !== undefined && inApp)
    return (
      <Button component={Link} to={to} {...shared}>
        {short}
      </Button>
    );
  if (to !== undefined)
    return (
      <Button component="a" href={to} {...shared}>
        {short}
      </Button>
    );
  return (
    <Button onClick={onClick} {...shared}>
      {short}
    </Button>
  );
}
