import { Drawer } from '@mantine/core';
import { type ReactNode, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SHEET_VARS, TOKENS } from '../../design-system/tokens';
import classes from './PickerSheet.module.css';

// One choice of the sheet: its key, its words, how many records it would keep and a mark drawn before its words (a language's flag).
export type PickerChoice = { value: string; label: string; count?: number; lead?: ReactNode };

// How far down a pull on the handle, in px, closes the sheet.
const PULL_CLOSES = 48;

/** The pick of one value for one filter, as a bottom sheet as tall as its rows (never over nine tenths of the screen, the rows scrolling past that) drawn where it stands, never in a portal: a grab handle, the filter’s name as its title with a close, and one row of 52 px a choice, each a radio with its words and, at its end in muted text, how many records it keeps. A choice may carry a mark before its words, which a reader of the screen skips. The chosen row is on the brand’s tint. A press on a row applies the choice and closes the sheet; the scrim, the close, Escape and a pull down on the handle close it unchanged. It holds no state: the screen says which is chosen and what a pick does. */
export function PickerSheet({
  opened,
  onClose,
  title,
  choices,
  chosen,
  onPick,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  choices: PickerChoice[];
  chosen: string;
  onPick: (value: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const from = useRef<number | null>(null);
  return (
    <Drawer.Root
      opened={opened}
      onClose={onClose}
      withinPortal={false}
      position="bottom"
      size="auto"
      // Mantine reads `size="auto"` as no size and falls back to the full height; the sheet's height is set as the variable it reads, so it is as tall as what it holds (the content's `max-height` still caps it).
      vars={SHEET_VARS}
      // Drawn in the page, Mantine’s fixed `inner` has no left edge: pinned to the screen’s, as `Sheet` and `Dialog` are, and the sheet itself is placed against the screen’s foot.
      styles={{
        inner: { insetInlineStart: 0 },
        content: { position: 'fixed', insetInline: 0, bottom: 0 },
      }}
    >
      <Drawer.Overlay />
      <Drawer.Content className={classes.content}>
        <div
          className={classes.handle}
          data-testid="picker-handle"
          onPointerDown={(event) => {
            from.current = event.clientY;
          }}
          onPointerMove={(event) => {
            if (from.current !== null && event.clientY - from.current > PULL_CLOSES) {
              from.current = null;
              onClose();
            }
          }}
          onPointerUp={() => {
            from.current = null;
          }}
          onPointerCancel={() => {
            from.current = null;
          }}
        >
          <div className={classes.grip} aria-hidden />
        </div>
        <Drawer.Header>
          <Drawer.Title style={TOKENS.dialogTitle}>{title}</Drawer.Title>
          <Drawer.CloseButton aria-label={t('parts.close')} />
        </Drawer.Header>
        <Drawer.Body className={classes.body}>
          <div role="radiogroup" aria-label={title}>
            {choices.map(({ value, label, count, lead }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={value === chosen}
                aria-labelledby={`${id}-${value}-words`}
                aria-describedby={count === undefined ? undefined : `${id}-${value}-count`}
                className={
                  value === chosen ? `${classes.choice} ${classes.chosen}` : classes.choice
                }
                onClick={() => onPick(value)}
              >
                <span className={classes.radio} aria-hidden />
                {lead && (
                  <span aria-hidden style={{ display: 'flex' }}>
                    {lead}
                  </span>
                )}
                <span id={`${id}-${value}-words`} className={classes.words}>
                  {label}
                </span>
                {count !== undefined && (
                  <span id={`${id}-${value}-count`} className={classes.count}>
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer.Root>
  );
}
