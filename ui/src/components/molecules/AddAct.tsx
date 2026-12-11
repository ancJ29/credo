import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { IconAction } from '../atoms/IconAction';

/** The "+" of a list's title row, drawn alone: the page's main act as an icon in the brand's colour (an address to go to, or a press), named for a reader of the screen by the act's words. `ListTitleRow` draws it at the end of its row; a page that draws its own head (a PC's title, a way back) draws the same "+" through it. */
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
