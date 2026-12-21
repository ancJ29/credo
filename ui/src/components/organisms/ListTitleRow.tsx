import { TitleRow } from '../molecules/TitleRow';
import { AddAct } from '../molecules/AddAct';

type ListAdd = { label: string; to?: string; onClick?: () => void };

/** A phone list's title row: the title and, where the page has one, its main act as the last icon (with no `add` the title stands alone), a "+" in the brand's colour (an address to go to, or a press), named for a reader of the screen by the act's words; a list a row of the More page opened has no way back before it, the bottom bar's lit More being its way back. */
export function ListTitleRow({ title, add }: { title: string; add?: ListAdd }) {
  return <TitleRow title={title} acts={add && <AddAct {...add} />} />;
}
