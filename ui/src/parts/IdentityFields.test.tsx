import { MAX_DESCRIPTION, MAX_FORMATTED_NAME } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { IdentityFields } from './IdentityFields';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en.settings;

/** Opens the advanced fold, and waits until the formatted name's box can be reached. */
const openFold = async () => {
  await userEvent.click(screen.getByRole('button', { name: words.formattedNameAdvanced }));
  await screen.findByRole('textbox', { name: words.formattedName });
};

describe('IdentityFields', () => {
  it('draws the fold open where the mock asks, as the walk has opened it', () => {
    draw(
      <IdentityFields
        name="An"
        formattedName="<b>An</b>"
        description=""
        foldOpen
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('textbox', { name: words.formattedName })).toBeDefined();
  });

  it('250.2 step 1: holds the name and the description, and under the advanced fold the formatted name with its hint and preview', async () => {
    draw(
      <IdentityFields
        name="An Phat"
        formattedName="<b>An</b> Phat"
        description="Rice"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.name }).value).toBe(
      'An Phat',
    );
    expect(screen.queryByRole('textbox', { name: words.formattedName })).toBeNull();
    await openFold();
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.formattedName }).value,
    ).toBe('<b>An</b> Phat');
    expect(screen.getByText(words.formattedNameHint)).toBeDefined();
    expect(screen.getByText(words.descriptionHint)).toBeDefined();
    expect(screen.getByText(words.formattedNamePreview)).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.description }).value).toBe(
      'Rice',
    );
    expect(document.querySelector('[aria-hidden="true"] b')?.textContent).toBe('An');
  });

  it('250.2 step 1: tells each field and what was typed, one key at a time', async () => {
    const onChange = vi.fn();
    draw(<IdentityFields name="" formattedName="" description="" onChange={onChange} />);
    await openFold();

    await user.type(screen.getByRole('textbox', { name: words.name }), 'N');
    await user.type(screen.getByRole('textbox', { name: words.formattedName }), 'F');
    await user.type(screen.getByRole('textbox', { name: words.description }), 'D');

    expect(onChange.mock.calls).toEqual([
      ['name', 'N'],
      ['formattedName', 'F'],
      ['description', 'D'],
    ]);
  });

  it('250.2 review: gives the formatted name and the description the bounds the record holds', async () => {
    draw(<IdentityFields name="" formattedName="" description="" onChange={vi.fn()} />);
    await openFold();

    expect(
      screen.getByRole('textbox', { name: words.formattedName }).getAttribute('maxlength'),
    ).toBe(String(MAX_FORMATTED_NAME));
    expect(screen.getByRole('textbox', { name: words.description }).getAttribute('maxlength')).toBe(
      String(MAX_DESCRIPTION),
    );
  });
});
