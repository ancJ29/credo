import { useLayoutEffect, useRef } from 'react';
import { TitleRow, type TitleBack } from '../molecules/TitleRow';
import { AddAct } from '../molecules/AddAct';
import classes from './ListTitleRow.module.css';

type ListAdd = { label: string; short?: string; to?: string; onClick?: () => void };

/** The height of the row, written on what holds it, for a search row that stays under it. */
const HEIGHT = '--credo-list-title';

function useWrittenHeight() {
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = row.current!;
    const holder = node.parentElement!;
    // A row not laid out has no height, and nothing is written.
    const write = () => {
      if (node.offsetHeight > 0) holder.style.setProperty(HEIGHT, `${node.offsetHeight}px`);
    };
    write();
    const watch = new ResizeObserver(write);
    watch.observe(node);
    return () => {
      watch.disconnect();
      holder.style.removeProperty(HEIGHT);
    };
  }, []);
  return row;
}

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
  const row = useWrittenHeight();
  return (
    <div ref={row} className={classes.stays}>
      <TitleRow
        title={title}
        back={back}
        flush={add?.short !== undefined}
        acts={add && <AddAct {...add} />}
      />
    </div>
  );
}
