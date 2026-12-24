import { ActionIcon, Box, Checkbox, Group, Modal, Stack, Text } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../atoms/ActionButton';
import { Tag } from '../atoms/Tag';
import { useMatches } from '../../useMatches';
import classes from './OpenableRow.module.css';
import {
  deptColour,
  ICON_SIZES,
  PHONE_QUERY,
  ROLES,
  SPACING,
  TOKENS,
  TYPE,
} from '../../design-system/tokens';

// A tick at the end of a row: its name for a screen reader, the words it shows beside it at every width, whether it is ticked, and what ticking does.
type Tick = {
  label: string;
  words?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** A row of a list that opens in place: its name (in a department's colour where it has a `slot`), then a note (a count), a mark and a tick where it has them, and a pencil that shows it opens (a row with a tick, at every width, puts its name on a line of its own with the pencil at its end, and its mark in a light tag, note and tick with its words on a line under it); the whole row is the press that opens what the screen puts under it, and the tick keeps a press of its own (44 px on a phone). On a phone, open draws what it holds as a full-screen step instead (the row's name its title, `Done` fixed at its foot, above what scrolls, closing it), nothing saved by it; from 768 it stays under the row. The row says only whether it is open; the screen holds that. */
export function OpenableRow({
  name,
  slot,
  note,
  mark,
  tick,
  open,
  onToggle,
  openLabel,
  children,
}: {
  name: string;
  /** A department's colour slot (1 to 9): its name is drawn in the colour the department has on every other screen. */
  slot?: number;
  note?: string;
  mark?: string;
  tick?: Tick;
  open: boolean;
  onToggle: () => void;
  openLabel: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Box py={SPACING.xs} px={SPACING.sm}>
      <Group
        justify="space-between"
        wrap="nowrap"
        gap={SPACING.sm}
        className={classes.head}
        data-tick={tick ? 'true' : undefined}
        onClick={onToggle}
      >
        <Group gap={SPACING.sm} wrap="nowrap" className={classes.side} style={{ minWidth: 0 }}>
          <Text
            {...TYPE.bodyStrong}
            className={classes.name}
            c={slot === undefined ? undefined : deptColour(slot)}
          >
            {name}
          </Text>
          {mark && (
            <span className={classes.mark}>
              <Tag>{mark}</Tag>
            </span>
          )}
        </Group>
        <Group gap={SPACING.sm} wrap="nowrap" className={classes.side}>
          {note && (
            <Text {...TYPE.caption} className={classes.note}>
              {note}
            </Text>
          )}
          {tick && (
            <div className={classes.tick} onClick={(event) => event.stopPropagation()}>
              <Checkbox
                aria-label={tick.label}
                label={tick.words && <Box component="span">{tick.words}</Box>}
                checked={tick.checked}
                onChange={(event) => tick.onChange(event.currentTarget.checked)}
              />
            </div>
          )}
          <ActionIcon
            variant="subtle"
            aria-label={openLabel}
            aria-expanded={open}
            className={classes.pencil}
          >
            <IconPencil size={ICON_SIZES.field} />
          </ActionIcon>
        </Group>
      </Group>
      {open && phone && (
        <Modal
          opened
          onClose={onToggle}
          fullScreen
          withinPortal={false}
          title={name}
          // Rendered inside the page, Mantine's fixed `inner` has no left edge: pinned to the screen's edge, as every full-screen dialog.
          // The window is a column whose body fills it, so the foot stands at the screen's foot under a short step too.
          classNames={{ content: classes.step, body: classes.stepBody }}
          styles={{
            inner: { insetInlineStart: 0 },
            title: TOKENS.dialogTitleScreen,
            body: { paddingBottom: 0 },
          }}
          closeButtonProps={{ 'aria-label': t('parts.close') }}
        >
          <Stack role="group" aria-label={openLabel} className={classes.stepBody}>
            {children}
            <div className={classes.foot} data-step-foot>
              <ActionButton meaning="main" wide onClick={onToggle}>
                {t('parts.done')}
              </ActionButton>
            </div>
          </Stack>
        </Modal>
      )}
      {open && !phone && (
        <Box
          role="group"
          aria-label={openLabel}
          mt={SPACING.sm}
          pt={SPACING.sm}
          style={{ borderTop: `1px solid ${ROLES.border}` }}
        >
          {children}
        </Box>
      )}
    </Box>
  );
}
