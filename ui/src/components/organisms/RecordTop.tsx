import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';
import { useInRouterContext, useNavigate } from 'react-router';
import { TitleRow } from '../molecules/TitleRow';
import classes from './RecordTop.module.css';

/** The way back of a record's page: its list (`href`, with the range or the search the page kept), its name for a reader
 * of the screen and the word drawn beside the chevron. */
export type TopBack = { href: string; label: string; words: string };

/** See its gallery entry. */
export function RecordTop({
  back,
  acts,
  editing = false,
  before,
}: {
  /** None while an edit that would be lost with the page is open. */
  back?: TopBack | undefined;
  /** "⋯", or "Hủy" while the record is edited. */
  acts?: ReactNode;
  editing?: boolean;
  /** The path the browser's back would show (`pathBefore`): where it is the list's, "‹" takes that back. */
  before?: () => string | undefined;
}) {
  const inApp = useInRouterContext();
  // The press that started or stopped the edit is gone with it, so the focus it left goes to the row's act; where the
  // row holds none, to the page's foot's ("Sửa").
  const row = useRef<HTMLDivElement>(null);
  const was = useRef(editing);
  useEffect(() => {
    if (was.current === editing) return;
    was.current = editing;
    if (document.activeElement !== document.body) return;
    const act =
      row.current!.querySelector('button') ??
      row.current!.parentElement!.querySelector<HTMLElement>('[data-testid="page-foot"] button');
    act?.focus({ preventScroll: true });
  }, [editing]);
  return (
    <div ref={row} className={classes.top} data-testid="record-top">
      {back && inApp ? (
        <InAppRow back={back} acts={acts} before={before} />
      ) : (
        <TitleRow back={back && { to: back.href, ...back }} acts={acts} />
      )}
    </div>
  );
}

/** The way back inside the app: the browser's back where the list is the page before, so that its scroll is as it was;
 * else the link's own move to the list. */
function InAppRow({
  back,
  acts,
  before,
}: {
  back: TopBack;
  acts: ReactNode;
  before: (() => string | undefined) | undefined;
}) {
  const navigate = useNavigate();
  const onClick = (event: MouseEvent) => {
    if (before?.() !== back.href.split('?')[0]) return;
    event.preventDefault();
    void navigate(-1);
  };
  return <TitleRow back={{ to: back.href, ...back, onClick }} acts={acts} />;
}
