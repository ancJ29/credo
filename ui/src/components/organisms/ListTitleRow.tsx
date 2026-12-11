import { TitleRow, type TitleBack } from '../molecules/TitleRow';
import { AddAct } from '../molecules/AddAct';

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
