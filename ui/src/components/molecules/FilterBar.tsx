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
  const left = filters.filter(({ row }) => row !== 'always');
  const inMore = left.filter(({ row }) => row === 'never' || !wide);
  const count = inMore.filter(({ set }) => set).length;
  // Below a PC everything that is not `always` is left over; from a PC only `never` is, so with none of those the button is not drawn there.
  const onlyBelow = !filters.some(({ row }) => row === 'never');
  // Ranges stand in a column of their own: the popover is then two columns.
  const ranges = left.filter(({ look }) => look === 'range');
  const field = ({ key, label, control, row, look }: BarFilter) => (
    <Box
      key={key}
      className={classes.field}
      data-look={look}
      hiddenFrom={row === 'wide' ? 'lg' : undefined}
    >
      {look === undefined && (
        <Text {...TYPE.fieldLabel} aria-hidden>
          {label}
        </Text>
      )}
      {control}
    </Box>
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
