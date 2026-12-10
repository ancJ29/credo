import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { IconAction } from '../atoms/IconAction';
import { TitleRow, type TitleBack } from '../molecules/TitleRow';

type ListAdd = { label: string; to?: string; onClick?: () => void };

/** A phone list's title row where the list has no search: the title and, where the page has one, its main act as the last icon (with no `add` the title stands alone), a "+" in the brand's colour (an address to go to, or a press), named for a reader of the screen by the act's words; given `back`, the way back stands before the title. */
export function ListTitleRow({
  title,
  add,
  back,
}: {
  title: string;
  add?: ListAdd;
  back?: TitleBack;
}) {
  return <TitleRow title={title} back={back} acts={add && <AddAct {...add} />} />;
}

/** The "+" of a list's title row: the page's main act as an icon in the brand's colour, named for a reader of the screen by the act's words, an address to go to or a press. A page that draws its own head (a PC's title, a way back) draws the same "+" through it. */
export function AddAct({ label, to, onClick }: ListAdd) {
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
