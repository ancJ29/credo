import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../design-system/tokens';
import { IconAction } from '../components/atoms/IconAction';
import { TitleRow } from '../components/molecules/TitleRow';

/** A phone list's title row where the list has no search: the title and the page's one main act as the last icon, a "+" in the brand's colour (an address to go to, or a press), named for a reader of the screen by the act's words. */
export function ListTitleRow({
  title,
  add,
}: {
  title: string;
  add?: { label: string; to?: string; onClick?: () => void };
}) {
  return (
    <TitleRow
      title={title}
      acts={
        add && (
          <IconAction
            accent
            to={add.to}
            onClick={add.onClick}
            label={add.label}
            icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
          />
        )
      }
    />
  );
}
