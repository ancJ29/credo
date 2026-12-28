import type { KeyboardEvent } from 'react';

/** The props of a `Textarea` that holds one line of words and grows by lines with them, so a long one is read whole as it
 * is typed: Enter makes no line in it, and a pasted line break reads as a space. */
export const oneLineBox = (value: string, onText: (text: string) => void) => ({
  autosize: true,
  minRows: 1,
  // its one line stands in the middle of the press (`theme.module.css`)
  'data-one-line': true,
  value,
  onChange: (event: { currentTarget: { value: string } }) =>
    onText(event.currentTarget.value.replace(/[\r\n]+/g, ' ')),
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key === 'Enter') event.preventDefault();
  },
});
