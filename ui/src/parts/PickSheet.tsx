import { Drawer, Portal, TextInput } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { type CSSProperties, type ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '../components/atoms/BottomSheet';
import { ActionButton } from '../components/atoms/ActionButton';
import { type PickerChoice, PickerChoices } from '../components/organisms/PickerSheet';
import { ICON_SIZES } from '../design-system/tokens';
import { holdsTyped, namedFirst } from '../listSearch';
import { useEscapeAlone } from '../useEscapeAlone';
import { useFirstRows } from '../useFirstRows';
import { useInSight } from '../useInSight';
import classes from './PickSheet.module.css';

/** A list of more choices than this has a search. */
const SEARCH_PAST = 8;
/** The most rows drawn at first; "Xem thêm" draws as many again. */
const DRAWN = 50;

/** One row: what is drawn of it, and what it is looked for by where that is more than its words. */
export type PickRow = PickerChoice & {
  /** Its code, looked for as its words are: a row found by it, or by its label, stands first. */
  code?: string | undefined;
  words?: readonly string[] | undefined;
  phone?: string | undefined;
};

/** Where the sheet stands: over an open keyboard, and, with a search, one height while its rows narrow. */
function standing(
  inSight: { height: number; top: number } | null,
  tall: boolean,
): CSSProperties | undefined {
  const under = inSight ? Math.max(0, window.innerHeight - inSight.top - inSight.height) : 0;
  if (under > 0) {
    const room = Math.round(inSight!.height * 0.95);
    return { bottom: under, maxHeight: room, ...(tall ? { height: room } : {}) };
  }
  return tall ? { height: '90%' } : undefined;
}

/**
 * The sheet a phone's pick box opens, drawn beside whatever window holds the box, so that its width and dark ground are
 * the screen's: the box's label, a search where there are more than `SEARCH_PAST` rows (never focused by us: the
 * keyboard opens when the person presses it), the rows, which alone scroll, and the foot. The chosen row is in view and
 * holds the focus as the sheet opens. `instead` takes the place of the search, the rows and the foot. With `recent`, in a
 * list that has a search, nothing typed: those rows stand first under "Gần đây", a chosen row that is none of them above
 * them, and the others come at "Xem thêm", under them.
 */
export function PickSheet({
  title,
  rows,
  chosen,
  multi,
  onPick,
  onClose,
  none,
  seed = '',
  foot,
  instead,
  recent,
}: {
  title: string;
  rows: PickRow[];
  chosen: string | readonly string[];
  multi?: boolean;
  onPick: (value: string) => void;
  onClose: () => void;
  /** Said where the search finds no row, or there is none. */
  none: string;
  /** What the search holds as the sheet opens. */
  seed?: string;
  /** What stays in view under the rows, given what is typed in the search. */
  foot?: ((typed: string) => ReactNode) | undefined;
  instead?: ReactNode;
  /** The values of the rows that stand first, in their order; asked once, as the sheet opens. */
  recent?: (() => readonly string[]) | undefined;
}) {
  const { t } = useTranslation();
  useEscapeAlone(onClose);
  const inSight = useInSight(window);
  const [typed, setTyped] = useState(seed);
  const searched = rows.length > SEARCH_PAST || seed !== '';
  const found =
    typed.trim() === ''
      ? rows
      : namedFirst(
          typed,
          rows.filter((row) => holdsTyped(typed, row.words ?? [row.label], row.phone ?? '')),
          (row) => [row.label, row.code ?? ''],
        );
  const held = typeof chosen === 'string' ? [chosen] : chosen;
  // Asked once: nothing moves under the finger as the orders held change beneath an open sheet.
  const [firstValues] = useState(() => recent?.() ?? []);
  const top = firstValues.flatMap((one) => rows.filter(({ value }) => value === one));
  const grouped = typed.trim() === '' && rows.length > SEARCH_PAST && top.length > 0;
  const above = grouped ? rows.filter((row) => held.includes(row.value) && !top.includes(row)) : [];
  const rest = grouped ? rows.filter((row) => !top.includes(row) && !above.includes(row)) : [];
  const [all, setAll] = useState(false);
  const [least] = useState(() =>
    top.length > 0 ? 0 : rows.findIndex(({ value }) => held.includes(value)) + 1,
  );
  const first = useFirstRows(grouped ? rest.length : found.length, { size: DRAWN, least });
  const choices = (label: string, shown: PickRow[], autoFocus: boolean) => (
    <PickerChoices
      label={label}
      choices={shown}
      chosen={chosen}
      multi={multi}
      autoFocus={autoFocus}
      onPick={onPick}
    />
  );
  const body = useRef<HTMLDivElement | null>(null);
  // As the sheet opens, and only then, the chosen row is brought to the middle of the list.
  const place = useCallback((node: HTMLDivElement | null) => {
    body.current = node;
    const row = node?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (node && row) node.scrollTop = row.offsetTop - (node.clientHeight - row.offsetHeight) / 2;
  }, []);
  return (
    // a node of its own, made as the sheet opens, so that it stands after the window on the page
    <Portal reuseTargetNode={false}>
      <BottomSheet
        opened
        onClose={onClose}
        title={title}
        contentStyle={standing(inSight, searched && instead === undefined)}
      >
        {instead ?? (
          <>
            {searched && (
              <div className={classes.search}>
                <TextInput
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  aria-label={t('parts.search')}
                  placeholder={t('parts.search')}
                  leftSection={<IconSearch size={ICON_SIZES.field} aria-hidden />}
                  value={typed}
                  onChange={(event) => {
                    setTyped(event.currentTarget.value);
                    body.current!.scrollTop = 0;
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </div>
            )}
            <Drawer.Body
              ref={place}
              className={classes.body}
              // with no row to start on, the list holds the focus: never the search
              tabIndex={found.length === 0 ? -1 : undefined}
              data-autofocus={found.length === 0 || undefined}
            >
              {found.length === 0 ? (
                <div className={classes.none} role="status">
                  {none}
                </div>
              ) : grouped ? (
                <>
                  {above.length > 0 && choices(title, above, true)}
                  <div className={classes.recent} aria-hidden>
                    {t('orders.recent')}
                  </div>
                  {choices(t('orders.recent'), top, above.length === 0)}
                  {all ? (
                    <div className={classes.rest}>
                      {choices(title, rest.slice(0, first.shown), false)}
                    </div>
                  ) : (
                    <div className={classes.more}>
                      <ActionButton meaning="other" onClick={() => setAll(true)}>
                        {t('pager.more', { count: Math.min(rest.length, DRAWN) })}
                      </ActionButton>
                    </div>
                  )}
                </>
              ) : (
                choices(title, found.slice(0, first.shown), true)
              )}
              {first.more && (!grouped || all) && <div className={classes.more}>{first.more}</div>}
            </Drawer.Body>
            {foot && <FootRow>{foot(typed.trim())}</FootRow>}
          </>
        )}
      </BottomSheet>
    </Portal>
  );
}

/** The sheet's foot, where it holds anything. */
function FootRow({ children }: { children: ReactNode }) {
  return children ? <div className={classes.foot}>{children}</div> : null;
}

/** The foot's row that does something else than choose: an icon and its words. */
export function SheetPress({
  icon,
  children,
  onPress,
}: {
  icon: ReactNode;
  children: string;
  onPress: () => void;
}) {
  return (
    <button type="button" className={classes.add} onClick={onPress}>
      {icon}
      {children}
    </button>
  );
}
