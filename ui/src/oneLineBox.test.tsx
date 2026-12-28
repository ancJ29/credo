import { Textarea } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { draw } from '../tests/render';
import { oneLineBox } from './oneLineBox';

function Box() {
  const [text, setText] = useState('');
  return <Textarea aria-label="Name" {...oneLineBox(text, setText)} />;
}

describe('a box of one line that grows with its words', () => {
  it('takes no new line from Enter, and reads a pasted line break as a space', async () => {
    const user = userEvent.setup();
    draw(<Box />);
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Name' });
    await user.type(box, 'Rose{Enter}tea');
    expect(box.value).toBe('Rosetea');
    await user.clear(box);
    await user.paste('Rose\r\n\ntea');
    expect(box.value).toBe('Rose tea');
  });
});
