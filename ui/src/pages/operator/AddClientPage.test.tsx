import { settingsFileOf } from '@credo/shared';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { AddClientPage } from './AddClientPage';
import { type Api, ApiError } from '../../api';

import { DICTIONARIES } from '../../i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const made = {
  link: '/login?client-code=minh-phat',
  rootName: 'root',
  password: 'q7Hn4VdM2xKp9sRw',
};

const page = (makeClient: Api['makeClient'], onSignedOut = vi.fn()) => {
  const rendered = draw(
    <AddClientPage api={{ makeClient } as unknown as Api} onSignedOut={onSignedOut} />,
  );
  return { onSignedOut, ...rendered };
};

async function fillAndMake(code = 'minh-phat', name = 'Minh Phát') {
  await user.type(screen.getByLabelText(labelled(words.operator.code)), code);
  await user.type(screen.getByLabelText(labelled(words.operator.companyName)), name);
  await user.type(screen.getByLabelText(labelled(words.operator.ownerName)), 'Nguyễn Thị Hoa');
  await userEvent.click(screen.getByRole('button', { name: words.operator.make }));
}

describe('AddClientPage', () => {
  it('one row under the form copies the link a company signs itself up at, its own address elsewhere and www from the operator’s', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    page(vi.fn<Api['makeClient']>());

    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(words.operator.copySignUpLink) }),
    );
    expect(writeText).toHaveBeenLastCalledWith(`${window.location.origin}/sign-up`);
    cleanup();

    vi.stubGlobal('location', new URL('https://operator.ridge.example.test/operator/clients/new'));
    try {
      page(vi.fn<Api['makeClient']>());
      await userEvent.click(
        screen.getByRole('button', { name: new RegExp(words.operator.copySignUpLink) }),
      );
      expect(writeText).toHaveBeenLastCalledWith('https://www.ridge.example.test/sign-up');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a group’s file picked goes with the create, the box left as it was', async () => {
    const makeClient = vi.fn<Api['makeClient']>(() =>
      Promise.resolve({ kind: 'made', client: made }),
    );
    page(makeClient);
    const text = settingsFileOf({ departments: [] }, 'mau');

    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File([text], 'mau.json', { type: 'application/json' }),
    );
    await screen.findByText(words.operator.groupFileNoPictures);
    await fillAndMake();

    expect(makeClient).toHaveBeenCalledExactlyOnceWith(
      'minh-phat',
      'Minh Phát',
      'Nguyễn Thị Hoa',
      undefined,
      text,
    );
  });

  it('Added: the link, the root’s name and the first password are shown once, then the operator adds another and the password is gone', async () => {
    const makeClient = vi.fn<Api['makeClient']>(() =>
      Promise.resolve({ kind: 'made', client: made }),
    );
    page(makeClient);
    await fillAndMake('  Minh-PHAT ');

    expect(
      await screen.findByRole('heading', { level: 2, name: words.operator.madeTitle }),
    ).toBeTruthy();
    expect(makeClient).toHaveBeenCalledExactlyOnceWith('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: labelled(words.operator.link) }).value,
    ).toBe(`${window.location.origin}/login?client-code=minh-phat`);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: labelled(words.operator.rootName) })
        .value,
    ).toBe('root');
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: labelled(words.operator.firstPassword),
      }).value,
    ).toBe(made.password);

    await userEvent.click(screen.getByRole('button', { name: words.operator.another }));

    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.operator.code)).value).toBe('');
    expect(document.body.innerHTML).not.toContain(made.password);
  });

  it('From the operator’s address the link shown is the company’s own address', async () => {
    vi.stubGlobal('location', new URL('https://operator.ridge.example.test/operator'));
    try {
      page(vi.fn<Api['makeClient']>(() => Promise.resolve({ kind: 'made', client: made })));
      await fillAndMake();

      expect(
        (
          await screen.findByRole<HTMLInputElement>('textbox', {
            name: labelled(words.operator.link),
          })
        ).value,
      ).toBe('https://minh-phat.ridge.example.test/login');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('After Add another client the operator makes a second client, the button ready again', async () => {
    const makeClient = vi.fn<Api['makeClient']>(() =>
      Promise.resolve({ kind: 'made', client: made }),
    );
    page(makeClient);
    await fillAndMake();
    await screen.findByRole('heading', { level: 2, name: words.operator.madeTitle });
    await userEvent.click(screen.getByRole('button', { name: words.operator.another }));

    await fillAndMake('hoa-moc', 'Hoa Mộc');

    expect(
      await screen.findByRole('heading', { level: 2, name: words.operator.madeTitle }),
    ).toBeTruthy();
    expect(makeClient).toHaveBeenCalledTimes(2);
    expect(makeClient).toHaveBeenLastCalledWith('hoa-moc', 'Hoa Mộc', 'Nguyễn Thị Hoa');
  });

  it('A code already taken is refused, says so, and what was typed stays', async () => {
    page(() => Promise.resolve({ kind: 'taken' }));
    await fillAndMake();

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.taken);
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.operator.code)).value).toBe(
      'minh-phat',
    );
    expect(
      screen.getByLabelText<HTMLInputElement>(labelled(words.operator.companyName)).value,
    ).toBe('Minh Phát');
  });

  it('a code found taken after a lost answer may be the company just made: said, and no other code is taken up', async () => {
    const makeClient = vi
      .fn<Api['makeClient']>()
      .mockRejectedValueOnce(new ApiError(500))
      .mockResolvedValue({ kind: 'taken' });
    page(makeClient);
    await user.type(screen.getByLabelText(labelled(words.operator.companyName)), 'Minh Phát');
    await user.type(screen.getByLabelText(labelled(words.operator.ownerPhone)), '0903123456');
    await user.type(screen.getByLabelText(labelled(words.operator.ownerName)), 'Nguyễn Thị Hoa');
    const make = () => user.click(screen.getByRole('button', { name: words.operator.make }));
    await make();
    await screen.findByText(words.operator.failed);
    await make();
    const said = words.operator.codeMaybeMade.replace('{{code}}', 'minh-phat');
    expect(await screen.findByText(said)).toBeTruthy();
    await make();
    expect(makeClient.mock.calls.map(([code]) => code)).toEqual([
      'minh-phat',
      'minh-phat',
      'minh-phat',
    ]);
  });

  it('A make that fails says nothing was made, and what was typed stays', async () => {
    const { onSignedOut } = page(() => Promise.reject(new ApiError(503)));
    await fillAndMake();

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.failed);
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.operator.code)).value).toBe(
      'minh-phat',
    );
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('A code not in the form sends nothing', async () => {
    const makeClient = vi.fn<Api['makeClient']>();
    page(makeClient);
    await fillAndMake('x');

    expect(screen.getByText(words.operator.codeInvalid)).toBeTruthy();
    expect(makeClient).not.toHaveBeenCalled();
  });

  it('A 401 on the make signs the operator out', async () => {
    const { onSignedOut } = page(() => Promise.reject(new ApiError(401)));
    await fillAndMake();

    await screen.findByRole('alert');
    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});
