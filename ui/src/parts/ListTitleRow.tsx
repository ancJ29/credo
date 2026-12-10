import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../design-system/tokens';
import { IconAction } from '../components/atoms/IconAction';
import { TitleRow, type TitleBack } from '../components/molecules/TitleRow';

/** A phone list's title row where the list has no search: the title and, where the page has one, its main act as the last icon (with no `add` the title stands alone), a "+" in the brand's colour (an address to go to, or a press), named for a reader of the screen by the act's words; given `back`, the way back stands before the title. */
export function ListTitleRow({
  title,
  add,
  back,
}: {
  title: string;
  add?: { label: string; to?: string; onClick?: () => void };
  back?: TitleBack;
}) {
  return (
    <TitleRow
      title={title}
      back={back}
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
