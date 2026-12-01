import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { languageChoices } from './languageChoices';

describe('languageChoices', () => {
  it('is one choice a language, in the order given, each with its own name and its flag', () => {
    const choices = languageChoices(['vi', 'en']);

    expect(choices.map(({ value, label }) => [value, label])).toEqual([
      ['vi', 'Tiếng Việt'],
      ['en', 'English'],
    ]);
    render(<>{choices[0].lead}</>);
    expect(screen.getByRole('img', { name: 'Tiếng Việt' })).toBeDefined();
  });
});
