import { Button, Drawer, Group, Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { WEIGHTS } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import classes from './FilterSheet.module.css';

// The act at the foot's start that clears the filters: its words and what it does.
export type FilterClear = { label: string; onClick: () => void };

/** A list’s filters on a phone: a bottom sheet drawn where it stands, never in a portal, as `Sheet` is, as tall as its filters (never over nine tenths of the screen). Its title names it, the filters it is given stand one under another (each names itself), and its foot, which stays in view, holds the quiet act that clears them at the start and "Done" at the end. It holds no filter’s state: a choice narrows the list at once, on the screen’s own. */
export function FilterSheet({
  opened,
  onClose,
  title,
  clear,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  clear: FilterClear;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Drawer.Root
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      position="bottom"
      size="auto"
      // Drawn in the page, Mantine's fixed `inner` has no left edge: pinned to the screen's, as `Sheet` and `Dialog` are, and
      // the sheet itself is placed against the screen's foot.
      styles={{
        inner: { insetInlineStart: 0 },
        content: { position: 'fixed', insetInline: 0, bottom: 0 },
      }}
    >
      <Drawer.Overlay />
      <Drawer.Content className={classes.content}>
        <Drawer.Header>
          <Drawer.Title fw={WEIGHTS.emphasis}>{title}</Drawer.Title>
          <Drawer.CloseButton aria-label={t('parts.close')} />
        </Drawer.Header>
        <Drawer.Body className={classes.body}>
          <Stack>{children}</Stack>
        </Drawer.Body>
        <div className={classes.foot}>
          <Group justify="space-between" wrap="nowrap">
            <Button variant="subtle" size="sm" fw={WEIGHTS.emphasis} onClick={clear.onClick}>
              {clear.label}
            </Button>
            <ActionButton meaning="main" onClick={onClose}>
              {t('parts.done')}
            </ActionButton>
          </Group>
        </div>
      </Drawer.Content>
    </Drawer.Root>
  );
}
