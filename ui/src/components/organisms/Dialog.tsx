import type { FlowColour } from '@credo/shared';
import { Drawer, Group, List, Modal, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import { type ReactNode, type SubmitEvent, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, SIZES, TONES, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { ActionRow } from '../atoms/ActionRow';
import { FormMessage } from '../molecules/FormMessage';
import { InRowOnPhone } from '../../inRowOnPhone';
import { BottomSheet } from '../atoms/BottomSheet';
import { Unbroken } from '../molecules/TitleRow';
import classes from './Dialog.module.css';

// One act of the foot: its words and what it does, and whether it waits or is under way. The main's `colour` (a company's pick) is worn unless the dialog is a danger.
export type DialogAct = {
  label: string;
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
  colour?: FlowColour;
};

// The foot's acts: the one main (pressed by Enter too), the others before it, and whether the main is a danger.
export type DialogActs = { main: DialogAct; others?: DialogAct[]; danger?: boolean };

// What a confirm says about what will happen: the tile in a tone with its icon, which starts the header, and the lines.
export type DialogConfirm = { tone: keyof typeof TONES; icon: ReactNode; lines: string[] };

/** The dialog an act on one record opens over its page: a title (on a phone’s full screen at the page title’s size; `whole`, a code inside it, is never broken across two lines) and the subject under it, what it holds, an optional problem and a foot of acts (the main one drawn in the colour it is given, never in a danger's; on a phone’s full screen it stays fixed at the bottom under a hairline while the form scrolls), or none when it is given none and its content holds its own buttons, the main last and a danger set at the start; a confirm adds a tile at the start of the title row and the lines of what will happen under it. It is centred from 768 and fills the screen on a phone, its buttons at full width with the main on top; given `wide` it is from 768 as wide as `SIZES.dialogWide` for two columns; given `sheet` it is instead, on a phone, a bottom sheet as tall as what it holds (never over nine tenths of the screen), the page dimmed behind it, with the grab handle, the title row and the close every bottom sheet has; given `mainFirst` it opens with its main act focused in place of its first box (for a dialog whose boxes come filled in); given `bar` (the label of its back press, and a `draw` that sets the back press and the main act in the app's `BottomBar`, which a part of this level cannot import), on a phone's full screen the foot is that bar (a square back press that closes the dialog, then the main act filling the rest) in place of the stacked buttons, and drawn as before without it. */
export function Dialog({
  opened,
  onClose,
  title,
  whole,
  subject,
  acts,
  problem,
  confirm,
  sheet,
  wide,
  hold,
  mainFirst,
  quiet,
  bar,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  whole?: string;
  subject?: string;
  acts?: DialogActs;
  problem?: string;
  confirm?: DialogConfirm;
  sheet?: boolean;
  wide?: boolean;
  hold?: boolean;
  mainFirst?: boolean;
  /** Opens with no box focused (a box's list or the keyboard would open over what the window shows); a press on a box does as usual. */
  quiet?: boolean;
  /** A phone's full-screen foot as a `BottomBar`: the accessible name of its back press, and the call that draws the bar round the back press and the main act. None: the stacked buttons, as before. */
  bar?: { back: string; draw: (back: ReactNode, main: ReactNode) => ReactNode };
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
            actColour={danger ? undefined : main.colour}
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
      {whole === undefined ? title : <Unbroken title={title} piece={whole} />}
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
  // A dialog with a box to type in opens with its first box focused (given `mainFirst`, with its main act, where that can be pressed), never the close X: Mantine's focus trap takes the element marked `data-autofocus`.
  // The boxes may come after the dialog opens (the add dialog draws its form once the setup is read, by which time the trap has settled on the X), so the first box is looked for after every draw; the draw that finds it unmarked marks it and moves the focus there.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = formRef.current;
    if (quiet) return;
    // Given `mainFirst`, the window has opened on something once anything in it is marked: the main act, or a box where the main act could not be pressed. It never goes on from there, whatever the main act's state later (a press waiting, a day cleared, a box that arrives): that would move the focus, and the box's list with it, under her hands. Without `mainFirst` the first box is looked for after every draw, as boxes may come after the dialog opens.
    if (mainFirst && form?.querySelector('[data-autofocus]')) return;
    // A read-only value (the credentials after adding a person) is never the first focus: a text box always shows its focus, and the value would look chosen. A dialog holding only such values opens on its main act; the value and its copy act are still reached by Tab.
    const box =
      (mainFirst ? form?.querySelector<HTMLElement>('[type=submit]:not([disabled])') : null) ??
      form?.querySelector<HTMLElement>(
        'input:not([type=hidden],[type=radio],[type=checkbox],[type=file],[type=button],[disabled],[readonly]), textarea:not([disabled],[readonly])',
      ) ??
      (form?.querySelector('[readonly]') ? form.querySelector<HTMLElement>('[type=submit]') : null);
    if (!box || box.hasAttribute('data-autofocus')) return;
    box.setAttribute('data-autofocus', '');
    box.focus();
  });
  // A problem that appears is brought into view above the sticky foot (the stylesheet's scroll margin is the foot's height), never left half under it.
  const problemRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem !== undefined) problemRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [problem]);
  const form = (
    <form ref={formRef} onSubmit={submit}>
      <Stack
        justify="space-between"
        mih={phone && !sheet ? 'calc(100dvh - 96px * var(--credo-scale, 1))' : undefined}
      >
        <Stack>
          {confirm && (
            <List spacing="xs" {...TYPE.confirmLine}>
              {confirm.lines.map((line) => (
                <List.Item key={line}>{line}</List.Item>
              ))}
            </List>
          )}
          {children}
          {problem !== undefined && (
            <div ref={problemRef} className={classes.problem}>
              <FormMessage kind="error">{problem}</FormMessage>
            </div>
          )}
        </Stack>
        {foot.length === 0 ? null : phone && bar !== undefined && !asSheet ? (
          bar.draw(
            <button type="button" className={classes.back} aria-label={bar.back} onClick={onClose}>
              <IconArrowLeft size={24} aria-hidden />
            </button>,
            foot[foot.length - 1],
          )
        ) : phone ? (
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
      <BottomSheet opened={opened} onClose={onClose} title={heading} hold={hold}>
        <Drawer.Body className={classes.body}>{form}</Drawer.Body>
      </BottomSheet>
    );
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      // Rendered inside the page, Mantine's fixed `inner` has a width but no left edge, so it starts where the page's text
      // does, past the side menu's padding, and a dialog at 768 hangs off the right of the screen. Pinned to the screen's edge.
      styles={{
        inner: { insetInlineStart: 0 },
        // A form that fills the phone's screen is a page: its title is the page title's.
        title: phone ? TOKENS.dialogTitleScreen : undefined,
      }}
      fullScreen={phone}
      size={wide && !phone ? `min(${SIZES.dialogWide}px, calc(100vw - 32px))` : undefined}
      // A held dialog is shut only by its own act.
      closeOnClickOutside={!hold}
      closeOnEscape={!hold}
      withCloseButton={!hold}
      closeButtonProps={{ 'aria-label': t('parts.close') }}
      title={heading}
    >
      <InRowOnPhone.Provider value={false}>{form}</InRowOnPhone.Provider>
    </Modal>
  );
}
