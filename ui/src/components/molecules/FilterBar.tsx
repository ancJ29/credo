import { useMediaQuery } from '@mantine/hooks';
import { Box, Indicator, Popover, Stack, Text } from '@mantine/core';
import { IconAdjustmentsHorizontal, IconFilterOff } from '@tabler/icons-react';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, SIZES, TONES, TYPE, WIDE_QUERY } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { IconAction } from '../atoms/IconAction';
import classes from './FilterBar.module.css';

/** A list’s filters on one line that never wraps: the search taking the free width (never narrower than its least, 240 px), the filters that sit in the row at the screen’s width, then, only where filters are left over, a “More” button (a sliders icon, the word and a badge counting the left-over filters that are set) opening a popover where they stand stacked, each under its name; given `clear` (a list passes it only while a search or a filter narrows), an icon button “Clear filters” (a filter-off icon, 44 px below a PC) ends the row, outside “More”, and a `room` filter then gives way to “More” below a PC. The stylesheet decides by width which sit in the row; a change in the popover applies at once; a press outside or Escape closes it and the focus goes back to “More”; a drop-down inside it draws its list inside the popover, so a press on an option is no press outside, and an Escape on an open list closes the list first. */
export function FilterBar({
  search,
  filters: given,
  clear,
}: {
  search: ReactNode;
  filters: BarFilter[];
  clear?: () => void;
}) {
  const { t } = useTranslation();
  // Only the badge's count reads the width; which filters sit in the row is the stylesheet's.
  const wide = useMediaQuery(WIDE_QUERY);
  // While the clear button is drawn it takes the room of one filter in a tablet's row: a `room` filter then sits in the row from a PC only, as a `wide` one does; otherwise it is `always` in the row.
  const filters = given.map((filter) =>
    filter.row === 'room'
      ? { ...filter, row: clear ? ('wide' as const) : ('always' as const) }
      : filter,
  );
  const [opened, setOpened] = useState(false);
  const target = useRef<HTMLSpanElement>(null);
  const left = filters.filter(({ row }) => row !== 'always');
  const inMore = left.filter(({ row }) => row === 'never' || !wide);
  const count = inMore.filter(({ set }) => set).length;
  // Below a PC everything that is not `always` is left over; from a PC only `never` is, so with none of those the button is not drawn there.
  const onlyBelow = !filters.some(({ row }) => row === 'never');
  const change = (next: boolean) => {
    setOpened(next);
    if (!next) target.current?.querySelector('button')?.focus();
  };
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
          <Popover
            opened={opened}
            onChange={change}
            position="bottom-end"
            withinPortal={false}
            floatingStrategy="fixed"
            width={280}
            // Escape is heard below: from "More" it closes the popover, and from an open drop-down inside it closes that first.
            closeOnEscape={false}
          >
            <Popover.Target>
              <span
                ref={target}
                onClick={() => change(!opened)}
                // The press stays on "More" while the popover is open, so its Escape is heard here.
                onKeyDown={(event) => event.key === 'Escape' && opened && change(false)}
                style={{ display: 'inline-flex' }}
              >
                <Indicator
                  label={count}
                  color={TONES.danger}
                  size={16}
                  disabled={count === 0}
                  inline
                >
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
              </span>
            </Popover.Target>
            <Popover.Dropdown
              onKeyDown={(event) => {
                // A drop-down inside answers its own Escape first; the popover closes on the next one.
                const target = event.target as HTMLElement;
                if (event.key === 'Escape' && target.getAttribute('aria-expanded') !== 'true')
                  change(false);
              }}
            >
              <Stack gap="sm">
                {left.map(({ key, label, control, row }) => (
                  <div key={key} className={classes.field}>
                    <Text {...TYPE.fieldLabel} aria-hidden>
                      {label}
                    </Text>
                    <Box hiddenFrom={row === 'wide' ? 'lg' : undefined}>{control}</Box>
                  </div>
                ))}
              </Stack>
            </Popover.Dropdown>
          </Popover>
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

// One filter of the bar: its key, its name (above it in the popover), the control that draws it, whether it is set, and where it sits: `always` in the row, `wide` in the row from a PC's width and in "More" below it, `room` as `always` but, while the clear button is drawn, as `wide` (the button takes its room at a tablet), `never` in "More" only.
export type BarFilter = {
  key: string;
  label: string;
  control: ReactNode;
  set: boolean;
  row: 'always' | 'wide' | 'room' | 'never';
};
