import { Combobox, Input, InputBase, type InputBaseProps } from '@mantine/core';
import { type ReactNode, type Ref, useId } from 'react';
import classes from './PickSheet.module.css';

/** A phone's date box or pick box: drawn as a box and pressed, never an input, so no keyboard opens. With `onClear` it has the ✕ that
 * empties it without opening. `readOnly` opens nothing. A window that focuses its first box finds it by `data-box-press`. */
export function BoxPress({
  shown,
  placeholder,
  onOpen,
  onClear,
  clearLabel,
  readOnly,
  boxRef,
  picks,
  labelHidden,
  strong,
  ...box
}: InputBaseProps & {
  id?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  /** The value as the box writes it; empty, the placeholder stands. */
  shown: ReactNode;
  placeholder?: string | undefined;
  onOpen: () => void;
  onClear?: (() => void) | undefined;
  /** The ✕'s name, given with `onClear`. */
  clearLabel?: string | undefined;
  readOnly?: boolean | undefined;
  boxRef: Ref<HTMLButtonElement>;
  /** A box of a list's choices: it has the up-and-down mark, a long value wraps, and its name says its value too. */
  picks?: boolean | undefined;
  /** The label is read and not drawn: the page says it on a line of its own. */
  labelHidden?: boolean | undefined;
  /** A chosen value is drawn in bold. */
  strong?: boolean | undefined;
}) {
  const made = useId();
  const id = box.id ?? made;
  const { 'aria-labelledby': labelledBy } = box;
  const named = box.label ? `${id}-label` : (labelledBy ?? id);
  const held = shown !== '' && shown !== null;
  return (
    <InputBase
      {...box}
      {...(picks
        ? {
            id,
            multiline: true,
            classNames: {
              input: strong && held ? `${classes.value} ${classes.strong}` : classes.value,
              ...(labelHidden ? { label: classes.labelHidden } : {}),
            },
            'aria-labelledby': held ? `${named} ${id}-value` : labelledBy,
          }
        : {})}
      component="button"
      type="button"
      ref={boxRef}
      pointer={!readOnly && !box.disabled}
      onClick={readOnly ? undefined : onOpen}
      aria-haspopup="dialog"
      data-box-press={readOnly ? undefined : true}
      rightSection={
        onClear ? (
          <Input.ClearButton aria-label={clearLabel} onClick={onClear} />
        ) : picks ? (
          <Combobox.Chevron />
        ) : undefined
      }
      // the list's mark lets a press through to the box
      rightSectionPointerEvents={picks && !onClear ? 'none' : 'all'}
    >
      {held ? (
        picks ? (
          <span id={`${id}-value`}>{shown}</span>
        ) : (
          shown
        )
      ) : (
        <Input.Placeholder>{placeholder}</Input.Placeholder>
      )}
    </InputBase>
  );
}
