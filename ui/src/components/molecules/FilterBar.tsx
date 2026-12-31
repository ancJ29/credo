import { Box, Indicator, Stack, Text } from '@mantine/core';
import { useClipboard } from '@mantine/hooks';
import { IconAdjustmentsHorizontal, IconFilterOff, IconLink } from '@tabler/icons-react';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, SIZES, TONES, TYPE, WIDE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { ButtonPopover } from '../atoms/ButtonPopover';
import { IconAction } from '../atoms/IconAction';
import classes from './FilterBar.module.css';

/** The clear button's width from a PC's width (`IconAction` at `input-sm`), the one width where a filter gives way. */
const CLEAR_WIDTH = 36;

/** See its gallery entry. */
export function FilterBar({
  search,
  filters: given,
  columns,
  clear,
  link,
}: {
  search: ReactNode;
  filters: BarFilter[];
  columns?: ReactNode;
  clear?: () => void;
  link?: () => string;
}) {
  const { t } = useTranslation();
  // Only the badge's count reads the width; which filters sit in the row is the stylesheet's.
  const wide = useMatches(null, WIDE_QUERY);
  const filters = given;
  const { row: line, squeezed } = useSqueezed(filters.some(({ gives }) => gives));
  const gone = ({ gives }: BarFilter) => squeezed && gives === true;
  const left = filters.filter(({ row }) => row !== 'always');
  const inMore = left.filter((one) => one.row === 'never' || !wide || gone(one));
  const count = inMore.filter(({ set }) => set).length;
  // Below a PC everything that is not `always` is left over; from a PC only `never` is, so with none of those the button is not drawn there.
  const onlyBelow = !filters.some(({ row }) => row === 'never');
  const moreHidden = onlyBelow && !filters.some(gone);
  // Ranges stand in a column of their own: the popover is then two columns.
  const ranges = left.filter(({ look }) => look === 'range');
  const field = (one: BarFilter) => {
    const { key, label, control, row, look } = one;
    return (
      <Box
        key={key}
        className={classes.field}
        data-look={look}
        hiddenFrom={row === 'wide' && !gone(one) ? 'lg' : undefined}
      >
        {look === undefined && (
          <Text {...TYPE.fieldLabel} aria-hidden>
            {label}
          </Text>
        )}
        {control}
      </Box>
    );
  };
  return (
    <div className={classes.row} ref={line}>
      <Box className={classes.search} miw={SIZES.searchLeast}>
        {search}
      </Box>
      {filters
        .filter(({ row }) => row !== 'never')
        .map((one) => (
          <Box
            key={one.key}
            className={classes.slot}
            visibleFrom={one.row === 'wide' ? 'lg' : undefined}
            data-squeezed={gone(one) || undefined}
          >
            {one.control}
          </Box>
        ))}
      {left.length > 0 && (
        <Box className={classes.more} data-more hiddenFrom={moreHidden ? 'lg' : undefined}>
          <ButtonPopover
            // Drawn anew, and so shut, as its button goes or comes: it never comes back open by itself.
            key={String(wide && moreHidden)}
            wide={ranges.length > 0}
            button={(opened) => (
              <Indicator label={count} color={TONES.danger} size={16} disabled={count === 0} inline>
                <ActionButton
                  meaning="other"
                  expanded={opened}
                  icon={<IconAdjustmentsHorizontal size={ICON_SIZES.button} />}
                  label={
                    count > 0
                      ? `${t('staff.filterMore')} (${t('staff.filterMoreSet', { count })})`
                      : undefined
                  }
                >
                  {t('staff.filterMore')}
                </ActionButton>
              </Indicator>
            )}
          >
            {ranges.length === 0 ? (
              <Stack gap="sm">{left.map(field)}</Stack>
            ) : (
              <div className={classes.two}>
                <Stack gap="sm">{left.filter(({ look }) => look !== 'range').map(field)}</Stack>
                <Stack gap="sm">{ranges.map(field)}</Stack>
              </div>
            )}
          </ButtonPopover>
        </Box>
      )}
      {columns && wide && <Box className={classes.columns}>{columns}</Box>}
      {link && (
        <Box className={classes.link} visibleFrom="sm">
          <LinkCopy address={link} />
        </Box>
      )}
      {clear && (
        <Box className={classes.clear} data-clear>
          <IconAction
            framed
            label={t('staff.filtersClear')}
            icon={<IconFilterOff size={ICON_SIZES.button} />}
            onClick={clear}
          />
        </Box>
      )}
    </div>
  );
}

/** Whether the line has no room for every control of its row, the search at its least: then a filter that gives way waits
 * in “More”. It is measured, since a select is as wide as its longest option, which the company's own records give. A
 * filter that gave way stays drawn, unseen and out of the line, so its width is still read. */
function useSqueezed(gives: boolean) {
  const row = useRef<HTMLDivElement>(null);
  const [squeezed, setSqueezed] = useState(false);
  // Measured again at every draw, since the controls may have changed; the row's own width is watched by one observer.
  const measure = useCallback(() => setSqueezed(overflows(row.current!)), []);
  useLayoutEffect(() => {
    if (gives) measure();
  });
  useLayoutEffect(() => {
    if (!gives) return;
    const watch = new ResizeObserver(measure);
    watch.observe(row.current!);
    return () => watch.disconnect();
  }, [gives, measure]);
  return { row, squeezed: gives && squeezed };
}

/** Whether the controls drawn in the row, the search counted at its least, the clear button's room counted drawn or not (the
 * first choice made draws it, and must move no filter) and “More” not counted, are wider than the row.
 * A row not yet laid out has no width, and nothing is said to overflow it. */
function overflows(row: HTMLDivElement) {
  // the search is first
  const [, ...rest] = [...row.children] as HTMLElement[];
  const widths = rest
    .filter((one) => !one.hasAttribute('data-more'))
    .map((one) => one.offsetWidth)
    .filter((width) => width > 0);
  const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
  const room = row.querySelector(':scope > [data-clear]') ? 0 : CLEAR_WIDTH + gap;
  const need = widths.reduce((sum, width) => sum + width + gap, SIZES.searchLeast + room);
  return row.clientWidth > 0 && need > row.clientWidth;
}

/** The link icon: a press copies the page's address and its tip and name say "Copied" for two seconds. */
function LinkCopy({ address }: { address: () => string }) {
  const { t } = useTranslation();
  const clipboard = useClipboard({ timeout: 2000 });
  return (
    <IconAction
      framed
      label={clipboard.copied ? t('staff.filterLinkCopied') : t('staff.filterLink')}
      icon={<IconLink size={ICON_SIZES.button} />}
      onClick={() => clipboard.copy(address())}
    />
  );
}

// One filter of the bar: its key, its name (above it in the popover), the control that draws it, whether it is set, and where it sits: `always` in the row, `wide` in the row from a PC's width and in "More" below it, `never` in "More" only.
export type BarFilter = {
  key: string;
  label: string;
  control: ReactNode;
  set: boolean;
  row: 'always' | 'wide' | 'never';
  // From a PC's width it waits in “More” where the row has no room for every control on one line.
  gives?: true;
  // How "More" draws it: none, its name above its control; `switch`, a switch that says its own sentence beside it, no name above (a press tall below a PC); `range`, a range of days that names itself, in the popover's right column.
  look?: 'switch' | 'range';
};
