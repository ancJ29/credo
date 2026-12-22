import { Box, Indicator, Stack, Text } from '@mantine/core';
import { useClipboard } from '@mantine/hooks';
import { IconAdjustmentsHorizontal, IconFilterOff, IconLink } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, SIZES, TONES, TYPE, WIDE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { ButtonPopover } from '../atoms/ButtonPopover';
import { IconAction } from '../atoms/IconAction';
import classes from './FilterBar.module.css';

/** A list’s filters on one line that never runs past the page’s margin: the search taking the free width (never narrower than its least, `SIZES.searchLeast`; where even that leaves no room, the last control wraps under the row), the filters that sit in the row at the screen’s width, then, only where filters are left over, a “More” button (a sliders icon, the word and a badge counting the left-over filters that are set) opening a popover where they stand stacked, each under its name; given `columns` (the button that chooses the table’s columns), that button after “More”, drawn from a PC’s width alone, where the list is a table; given `clear` (a list passes it only while a search or a filter narrows), an icon button “Clear filters” (a filter-off icon, 44 px below a PC) ends the row, outside “More”; given `link` (what the page’s address is), an icon button “Copy link” (a link icon, framed as “Clear filters”, drawn from 768) after “More” and the columns’ button, which copies the address and says “Copied” for two seconds. A filter may take a `look`: `switch`, a switch with its own sentence beside it and no name above it, its row a press tall below a PC; or `range`, a range of days that names itself, standing in the popover’s right column. Where “More” holds a range its popover is two columns, as wide as the page allows less its margins and scrolling inside where it is taller than the window: the filters left of it, the ranges right. Without a `look` and a `link` the bar is drawn as it was. The stylesheet decides by width which sit in the row; a change in the popover applies at once; a press outside or Escape closes it and the focus goes back to “More”; a drop-down inside it draws its list inside the popover, so a press on an option is no press outside, and an Escape on an open list closes the list first. */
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
  const left = filters.filter(({ row }) => row !== 'always');
  const inMore = left.filter(({ row }) => row === 'never' || !wide);
  const count = inMore.filter(({ set }) => set).length;
  // Below a PC everything that is not `always` is left over; from a PC only `never` is, so with none of those the button is not drawn there.
  const onlyBelow = !filters.some(({ row }) => row === 'never');
  // Ranges stand in a column of their own: the popover is then two columns.
  const ranges = left.filter(({ look }) => look === 'range');
  const field = ({ key, label, control, row, look }: BarFilter) => (
    <div key={key} className={classes.field} data-look={look}>
      {look === undefined && (
        <Text {...TYPE.fieldLabel} aria-hidden>
          {label}
        </Text>
      )}
      <Box hiddenFrom={row === 'wide' ? 'lg' : undefined}>{control}</Box>
    </div>
  );
  return (
    <div className={classes.row}>
      <Box className={classes.search} miw={SIZES.searchLeast}>
        {search}
      </Box>
      {filters
        .filter(({ row }) => row !== 'never')
        .map(({ key, control, row }) => (
          <Box key={key} className={classes.slot} visibleFrom={row === 'wide' ? 'lg' : undefined}>
            {control}
          </Box>
        ))}
      {left.length > 0 && (
        <Box className={classes.more} hiddenFrom={onlyBelow ? 'lg' : undefined}>
          <ButtonPopover
            wide={ranges.length > 0}
            button={
              <Indicator label={count} color={TONES.danger} size={16} disabled={count === 0} inline>
                <ActionButton
                  meaning="other"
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
            }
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
        <Box className={classes.clear}>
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
  // How "More" draws it: none, its name above its control; `switch`, a switch that says its own sentence beside it, no name above (a press tall below a PC); `range`, a range of days that names itself, in the popover's right column.
  look?: 'switch' | 'range';
};
