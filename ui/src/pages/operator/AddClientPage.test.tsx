import { settingsFileOf } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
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

const noCompany = () => Promise.resolve({ companies: [], whole: true });
const page = (makeClient: Api['makeClient'], onSignedOut = vi.fn()) => {
  const rendered = draw(
    <AddClientPage
      api={{ makeClient, companiesOfPhone: noCompany } as unknown as Api}
      onSignedOut={onSignedOut}
    />,
  );
  return { onSignedOut, ...rendered };
};

const box = (word: string) => screen.getByLabelText<HTMLInputElement>(labelled(word));
const PHONE = '0903123456';
/** The three boxes a company needs; its code is made from the name. */
async function fill(name = 'Minh Phát') {
  await user.type(box(words.operator.companyName), name);
  await user.type(box(words.operator.ownerPhone), PHONE);
  await user.type(box(words.operator.ownerName), 'Nguyễn Thị Hoa');
}
const make = () => userEvent.click(screen.getByRole('button', { name: words.operator.make }));
async function fillAndMake(name?: string) {
  await fill(name);
  await make();
}
/** The code typed by hand, over the one made from the name. */
async function typeCode(code: string) {
  await userEvent.click(screen.getByRole('button', { name: words.operator.codeEdit }));
  await user.clear(box(words.operator.code));
  await user.type(box(words.operator.code), code);
}
/** What the make is sent: the code, the name, the owner, no box, the file, the phone. */
const sent = (code: string, name: string, file?: string) =>
  [code, name, 'Nguyễn Thị Hoa', undefined, file, PHONE] as const;
/** The window of the message for the owner of the company just made. */
const madeWindow = async (name = 'Minh Phát') =>
  within(
    await screen.findByRole('dialog', {
      name: new RegExp(words.operator.madeTitle.replace('{{name}}', name)),
    }),
  );
const messageIn = (sheet: Awaited<ReturnType<typeof madeWindow>>) =>
  sheet.getByRole<HTMLTextAreaElement>('textbox', { name: words.invite.message }).value;
/** Copied, so that leaving asks nothing, and left by the press named. */
async function copyAndLeave(sheet: Awaited<ReturnType<typeof madeWindow>>, press: string) {
  await userEvent.click(sheet.getByRole('button', { name: words.invite.copy }));
  await userEvent.click(sheet.getByRole('button', { name: press }));
}

/** Where the router stands, for a press that opens a page. */
function Where() {
  return <p data-testid="at">{useLocation().pathname}</p>;
}

describe('AddClientPage', () => {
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

    expect(makeClient).toHaveBeenCalledExactlyOnceWith(...sent('minh-phat', 'Minh Phát', text));
  });

  it('Added: the link, the phone and the first password are shown once, then the operator adds another and the password is gone', async () => {
    const makeClient = vi.fn<Api['makeClient']>(() =>
      Promise.resolve({ kind: 'made', client: made }),
    );
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    page(makeClient);
    await fill();
    await typeCode('  Minh-PHAT ');
    await make();

    const sheet = await madeWindow();
    expect(makeClient).toHaveBeenCalledExactlyOnceWith(...sent('minh-phat', 'Minh Phát'));
    expect(sheet.getByText('minh-phat')).toBeTruthy();
    for (const line of [
      words.operator.messageLink.replace(
        '{{link}}',
        `${window.location.origin}/login?client-code=minh-phat`,
      ),
      words.operator.messagePhone.replace('{{phone}}', '0903-123-456'),
      words.operator.messagePassword.replace('{{password}}', made.password),
    ])
      expect(messageIn(sheet).split('\n')).toContain(line);

    await copyAndLeave(sheet, words.operator.another);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(box(words.operator.companyName).value).toBe('');
    expect(box(words.operator.ownerPhone).value).toBe('');
    expect(document.body.innerHTML).not.toContain(made.password);
  });

  it('From the operator’s address the link in the message is the company’s own address', async () => {
    vi.stubGlobal('location', new URL('https://operator.ridge.example.test/operator'));
    try {
      page(vi.fn<Api['makeClient']>(() => Promise.resolve({ kind: 'made', client: made })));
      await fillAndMake();

      expect(messageIn(await madeWindow())).toContain(
        words.operator.messageLink.replace(
          '{{link}}',
          'https://minh-phat.ridge.example.test/login',
        ),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('After Add another client the operator makes a second client, the button ready again, and “Done” goes to the list', async () => {
    const makeClient = vi.fn<Api['makeClient']>(() =>
      Promise.resolve({ kind: 'made', client: made }),
    );
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    draw(
      <>
        <AddClientPage api={{ makeClient } as unknown as Api} onSignedOut={vi.fn()} />
        <Where />
      </>,
    );
    await fillAndMake();
    await copyAndLeave(await madeWindow(), words.operator.another);

    await fillAndMake('Hoa Mộc');

    const sheet = await madeWindow('Hoa Mộc');
    expect(makeClient).toHaveBeenCalledTimes(2);
    expect(makeClient).toHaveBeenLastCalledWith(...sent('hoa-moc', 'Hoa Mộc'));
    await copyAndLeave(sheet, words.parts.done);
    expect(screen.getByTestId('at').textContent).toBe('/operator/clients');
  });

  it('the codes held by companies and by waiting requests are passed over, read again after a make', async () => {
    const listClients = vi
      .fn<() => Promise<{ code: string }[]>>()
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ code: 'hoa-moc' }]);
    const makeClient = vi.fn<Api['makeClient']>(() =>
      Promise.resolve({ kind: 'made', client: made }),
    );
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const companiesOfPhone = vi.fn(() => Promise.reject(new ApiError(503)));
    draw(
      <AddClientPage
        api={
          {
            makeClient,
            listClients,
            listSignUps: () => Promise.resolve([{ code: 'minh-phat' }]),
            companiesOfPhone,
          } as unknown as Api
        }
        onSignedOut={vi.fn()}
      />,
    );
    await fillAndMake();
    expect(makeClient).toHaveBeenLastCalledWith(...sent('minh-phat-2', 'Minh Phát'));
    expect(companiesOfPhone).toHaveBeenCalledWith(PHONE);
    await copyAndLeave(await madeWindow(), words.operator.another);

    await fill('Hoa Mộc');

    expect(
      await screen.findByText(words.operator.codeHeld.replace('{{code}}', 'hoa-moc')),
    ).toBeTruthy();
    expect(await screen.findByText(words.operator.phoneUnchecked)).toBeTruthy();
  });

  it('A code already taken is refused, says so, and what was typed stays', async () => {
    page(() => Promise.resolve({ kind: 'taken' }));
    await fill();
    await typeCode('minh-phat');
    await make();

    expect(
      await screen.findByText(words.operator.codeHeld.replace('{{code}}', 'minh-phat')),
    ).toBeTruthy();
    expect(box(words.operator.code).value).toBe('minh-phat');
    expect(box(words.operator.companyName).value).toBe('Minh Phát');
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

  it('A make that fails says it may not have been made, and what was typed stays', async () => {
    const { onSignedOut } = page(() => Promise.reject(new ApiError(503)));
    await fillAndMake();

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.failed);
    expect(box(words.operator.companyName).value).toBe('Minh Phát');
    expect(box(words.operator.ownerName).value).toBe('Nguyễn Thị Hoa');
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('A code not in the form sends nothing', async () => {
    const makeClient = vi.fn<Api['makeClient']>();
    page(makeClient);
    await fill();
    await typeCode('x');
    await make();

    expect(screen.getByText(words.operator.codeShort)).toBeTruthy();
    expect(makeClient).not.toHaveBeenCalled();
  });

  it('A 401 on the make signs the operator out, the form as typed', async () => {
    const { onSignedOut } = page(() => Promise.reject(new ApiError(401)));
    await fillAndMake();

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
    expect(box(words.operator.companyName).value).toBe('Minh Phát');
    expect(box(words.operator.ownerName).value).toBe('Nguyễn Thị Hoa');
  });
});
