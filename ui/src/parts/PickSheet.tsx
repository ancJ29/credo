import { Drawer, Portal, TextInput } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { type CSSProperties, type ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '../components/atoms/BottomSheet';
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
 * holds the focus as the sheet opens. `instead` takes the place of the search, the rows and the foot.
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
  const [least] = useState(() => rows.findIndex(({ value }) => held.includes(value)) + 1);
  const first = useFirstRows(found.length, { size: DRAWN, least });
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
                    if (body.current) body.current.scrollTop = 0;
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
              ) : (
                <PickerChoices
                  label={title}
                  choices={found.slice(0, first.shown)}
                  chosen={chosen}
                  multi={multi}
                  autoFocus
                  onPick={onPick}
                />
              )}
              {first.more && <div className={classes.more}>{first.more}</div>}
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
