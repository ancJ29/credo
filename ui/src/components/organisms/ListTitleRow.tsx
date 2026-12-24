import { TitleRow, type TitleBack } from '../molecules/TitleRow';
import { AddAct } from '../molecules/AddAct';

type ListAdd = { label: string; to?: string; onClick?: () => void };

/** See its gallery entry. */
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
