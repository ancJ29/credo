import { Drawer, Group, List, Modal, Stack, Text, ThemeIcon } from '@mantine/core';
import { type ReactNode, type SubmitEvent, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, SHEET_VARS, SIZES, TONES, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { ActionRow } from '../atoms/ActionRow';
import { FormMessage } from '../molecules/FormMessage';
import { SheetHandle } from '../atoms/SheetHandle';
import classes from './Dialog.module.css';

// One act of the foot: its words and what it does, and whether it waits or is under way.
export type DialogAct = { label: string; onClick: () => void; busy?: boolean; disabled?: boolean };

// The foot's acts: the one main (pressed by Enter too), the others before it, and whether the main is a danger.
export type DialogActs = { main: DialogAct; others?: DialogAct[]; danger?: boolean };

// What a confirm says about what will happen: the tile in a tone with its icon, which starts the header, and the lines.
export type DialogConfirm = { tone: keyof typeof TONES; icon: ReactNode; lines: string[] };

/** The dialog an act on one record opens over its page: a title and the subject under it, what it holds, an optional problem and a foot of acts (on a phone’s full screen it stays fixed at the bottom while the form scrolls), or none when it is given none and its content holds its own buttons, the main last and a danger set at the start; a confirm adds a tile at the start of the title row and the lines of what will happen under it. It is centred from 768 and fills the screen on a phone, its buttons at full width with the main on top; given `sheet` it is instead, on a phone, a bottom sheet as tall as what it holds (never over nine tenths of the screen), the page dimmed behind it, with the grab handle, the title row and the close every bottom sheet has. */
export function Dialog({
  opened,
  onClose,
  title,
  subject,
  acts,
  problem,
  confirm,
  sheet,
  hold,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  subject?: string;
  acts?: DialogActs;
  problem?: string;
  confirm?: DialogConfirm;
  sheet?: boolean;
  hold?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const { main, others = [], danger } = acts ?? {};
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    // React carries a submit up through the portal to every form the dialog is drawn inside; this form's submit is its own.
    event.stopPropagation();
    main?.onClick();
  };
  const foot =
    main === undefined
      ? []
      : [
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
  const titled = (
    <>
      {title}
      {subject !== undefined && (
        <Text
          span
          display="block"
          mt={TOKENS.dialogSubjectGap}
          lh={TOKENS.dialogSubjectLine}
          {...TYPE.caption}
        >
          {subject}
        </Text>
      )}
    </>
  );
  // The confirm's tile starts the title row; the heading holds phrasing elements only, so the tile is a span, and the title wraps beside it, never under it.
  const heading = confirm ? (
    <Group component="span" wrap="nowrap" align="flex-start" gap="sm">
      <ThemeIcon
        component="span"
        aria-hidden="true"
        size={SIZES.dialogTile}
        radius="xl"
        variant="light"
        color={TONES[confirm.tone]}
      >
        {confirm.icon}
      </ThemeIcon>
      <span style={{ flex: 1, minWidth: 0 }}>{titled}</span>
    </Group>
  ) : (
    titled
  );
  const asSheet = phone && sheet;
  // A dialog with a box to type in opens with its first box focused, never the close X: Mantine's focus trap takes the element marked `data-autofocus`.
  // The boxes may come after the dialog opens (the add dialog draws its form once the setup is read, by which time the trap has settled on the X), so the first box is looked for after every draw; the draw that finds it unmarked marks it and moves the focus there.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const box = formRef.current?.querySelector<HTMLElement>(
      'input:not([type=hidden],[type=radio],[type=checkbox],[type=file],[type=button],[disabled]), textarea:not([disabled])',
    );
    if (!box || box.hasAttribute('data-autofocus')) return;
    box.setAttribute('data-autofocus', '');
    box.focus();
  });
  const form = (
    <form ref={formRef} onSubmit={submit}>
      <Stack
        justify="space-between"
        mih={phone && !sheet ? 'calc(100dvh - 96px * var(--credo-scale, 1))' : undefined}
      >
        <Stack>
          {confirm && (
            <List spacing="xs">
              {confirm.lines.map((line) => (
                <List.Item key={line}>{line}</List.Item>
              ))}
            </List>
          )}
          {children}
          {problem !== undefined && <FormMessage kind="error">{problem}</FormMessage>}
        </Stack>
        {foot.length === 0 ? null : phone ? (
          <Stack gap="xs" className={asSheet ? undefined : classes.foot}>
            {foot.reverse()}
          </Stack>
        ) : (
          <ActionRow>{foot}</ActionRow>
        )}
      </Stack>
    </form>
  );
  if (asSheet)
    return (
      <Drawer.Root
        opened={opened}
        onClose={onClose}
        // A held sheet is shut only by its own act: not by a tap outside, a pull on the handle, the close X or Escape.
        closeOnClickOutside={!hold}
        closeOnEscape={!hold}
        withinPortal={false}
        position="bottom"
        size="auto"
        // Mantine reads `size="auto"` as no size and falls back to the full height; the sheet's height is set as the variable it reads, so it is as tall as what it holds (the content's `max-height` still caps it).
        vars={SHEET_VARS}
        // Pinned to the screen's left edge and foot, so the sheet is the screen's whole width.
        styles={{
          inner: { insetInlineStart: 0 },
          content: { position: 'fixed', insetInline: 0, bottom: 0 },
        }}
      >
        <Drawer.Overlay />
        <Drawer.Content className={classes.sheet}>
          <SheetHandle onClose={hold ? () => {} : onClose} />
          <Drawer.Header>
            <Drawer.Title style={TOKENS.dialogTitle}>{heading}</Drawer.Title>
            {!hold && <Drawer.CloseButton aria-label={t('parts.close')} />}
          </Drawer.Header>
          <Drawer.Body className={classes.body}>{form}</Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
    );
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      // Rendered inside the page, Mantine's fixed `inner` has a width but no left edge, so it starts where the page's text
      // does, past the side menu's padding, and a dialog at 768 hangs off the right of the screen. Pinned to the screen's edge.
      styles={{ inner: { insetInlineStart: 0 } }}
      fullScreen={phone}
      // A held dialog is shut only by its own act.
      closeOnClickOutside={!hold}
      closeOnEscape={!hold}
      withCloseButton={!hold}
      closeButtonProps={{ 'aria-label': t('parts.close') }}
      title={heading}
    >
      {form}
    </Modal>
  );
}
