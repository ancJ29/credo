import { MantineProvider, TextInput } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { themeOf } from './appTheme';

const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;

describe('a field’s parts in the app’s theme', () => {
  it('draw the label, the input, the hint, then the error, so fields in one row share an input line', () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <TextInput label="Code" description="Three letters" error="Taken" />
      </MantineProvider>,
    );

    const label = screen.getByText('Code', { selector: 'label' });
    const input = screen.getByRole('textbox');
    const hint = screen.getByText('Three letters');
    const error = screen.getByText('Taken');

    expect(label.compareDocumentPosition(input) & FOLLOWING).toBeTruthy();
    expect(input.compareDocumentPosition(hint) & FOLLOWING).toBeTruthy();
    expect(hint.compareDocumentPosition(error) & FOLLOWING).toBeTruthy();
  });
});
