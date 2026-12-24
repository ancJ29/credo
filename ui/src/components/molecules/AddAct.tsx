import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { IconAction } from '../atoms/IconAction';

/** See its gallery entry. */
export function AddAct({
  label,
  to,
  onClick,
}: {
  label: string;
  to?: string;
  onClick?: () => void;
}) {
  return (
    <IconAction
      accent
      to={to}
      onClick={onClick}
      label={label}
      icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
    />
  );
}
