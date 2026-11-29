import { List, Modal, Stack, Text, ThemeIcon } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import type { ReactNode, SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, TONES, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { ActionRow } from '../molecules/ActionRow';
import { FormMessage } from '../molecules/FormMessage';

// One act of the foot: its words and what it does, and whether it waits or is under way.
export type DialogAct = { label: string; onClick: () => void; busy?: boolean; disabled?: boolean };

// The foot's acts: the one main (pressed by Enter too), the others before it, and whether the main is a danger.
export type DialogActs = { main: DialogAct; others?: DialogAct[]; danger?: boolean };

// What a confirm says about what will happen: a tile in a tone with its icon, and the lines.
export type DialogConfirm = { tone: keyof typeof TONES; icon: ReactNode; lines: string[] };

/** The dialog an act on one record opens over its page: a title and the subject under it, what it holds, an optional problem and a foot of acts, the main last and a danger set at the start; a confirm adds a tile and the lines of what will happen. It is centred from 768 and fills the screen on a phone, its buttons at full width with the main on top. */
export function Dialog({
  opened,
  onClose,
  title,
  subject,
  acts,
  problem,
  confirm,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  subject?: string;
  acts: DialogActs;
  problem?: string;
  confirm?: DialogConfirm;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE_QUERY);
  const { main, others = [], danger } = acts;
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    main.onClick();
  };
  const foot = [
    ...others.map((act) => (
      <ActionButton
        key={act.label}
        meaning="other"
        wide={phone}
        onClick={act.onClick}
        busy={act.busy}
        disabled={act.disabled}
      >
        {act.label}
      </ActionButton>
    )),
    <ActionButton
      key={main.label}
      meaning={danger ? 'danger' : 'main'}
      submit
      wide={phone}
      busy={main.busy}
      disabled={main.disabled}
    >
      {main.label}
    </ActionButton>,
  ];
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      // Rendered inside the page, Mantine's fixed `inner` has a width but no left edge, so it starts where the page's text
      // does, past the side menu's padding, and a dialog at 768 hangs off the right of the screen. Pinned to the screen's edge.
      styles={{ inner: { insetInlineStart: 0 } }}
      fullScreen={phone}
      closeButtonProps={{ 'aria-label': t('parts.close') }}
      title={
        <>
          {title}
          {subject !== undefined && (
            <Text span display="block" {...TYPE.caption}>
              {subject}
            </Text>
          )}
        </>
      }
    >
      <form onSubmit={submit}>
        <Stack justify="space-between" mih={phone ? 'calc(100dvh - 96px)' : undefined}>
          <Stack>
            {confirm && (
              <>
                <ThemeIcon size="xl" radius="xl" variant="light" color={TONES[confirm.tone]}>
                  {confirm.icon}
                </ThemeIcon>
                <List spacing="xs">
                  {confirm.lines.map((line) => (
                    <List.Item key={line}>{line}</List.Item>
                  ))}
                </List>
              </>
            )}
            {children}
            {problem !== undefined && <FormMessage kind="error">{problem}</FormMessage>}
          </Stack>
          {phone ? <Stack gap="xs">{foot.reverse()}</Stack> : <ActionRow>{foot}</ActionRow>}
        </Stack>
      </form>
    </Modal>
  );
}
