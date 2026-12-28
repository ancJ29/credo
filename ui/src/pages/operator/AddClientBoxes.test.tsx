import { screen, waitFor } from '@testing-library/react';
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
const GIB = 1024 ** 3;
const made = {
  link: '/login?client-code=minh-phat',
  rootName: 'root',
  password: 'q7Hn4VdM2xKp9sRw',
};
const TWO = [
  { name: 'home', companies: 4, freeBytes: 38 * GIB },
  { name: 'b2', companies: 0, freeBytes: 112 * GIB },
];

const page = (operatorBoxes: Api['operatorBoxes']) => {
  const makeClient = vi.fn<Api['makeClient']>(() =>
    Promise.resolve({ kind: 'made', client: made }),
  );
  draw(
    <AddClientPage api={{ makeClient, operatorBoxes } as unknown as Api} onSignedOut={vi.fn()} />,
  );
  return makeClient;
};

const PHONE = '0903123456';
/** The window of the message for the owner of the company just made. */
const madeWindow = () =>
  screen.findByRole('dialog', {
    name: new RegExp(words.operator.madeTitle.replace('{{name}}', 'Minh Phát')),
  });
/** What the make is sent: the code made from the name, the box, no file, the phone. */
const sent = (box: string | undefined) =>
  ['minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa', box, undefined, PHONE] as const;

async function fillAndMake() {
  await user.type(screen.getByLabelText(labelled(words.operator.companyName)), 'Minh Phát');
  await user.type(screen.getByLabelText(labelled(words.operator.ownerPhone)), PHONE);
  await user.type(screen.getByLabelText(labelled(words.operator.ownerName)), 'Nguyễn Thị Hoa');
  await userEvent.click(screen.getByRole('button', { name: words.operator.make }));
}

describe('AddClientPage, the boxes', () => {
  it('The page reads the boxes and a company is made on the one picked', async () => {
    const makeClient = page(() => Promise.resolve(TWO));
    await userEvent.click(await screen.findByRole('radio', { name: /^b2/ }));

    await fillAndMake();

    expect(await madeWindow()).toBeTruthy();
    expect(makeClient).toHaveBeenCalledExactlyOnceWith(...sent('b2'));
  });

  it('With the home box left chosen no box is sent', async () => {
    const makeClient = page(() => Promise.resolve(TWO));
    await screen.findByRole('radio', { name: /^home/ });

    await fillAndMake();

    expect(await madeWindow()).toBeTruthy();
    expect(makeClient).toHaveBeenCalledExactlyOnceWith(...sent(undefined));
  });

  it('A list that does not come leaves the form with no choice, and a company is made on the home box', async () => {
    const makeClient = page(() => Promise.reject(new ApiError(503)));

    await fillAndMake();

    expect(await madeWindow()).toBeTruthy();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(makeClient).toHaveBeenCalledExactlyOnceWith(...sent(undefined));
  });

  it('signs the person out where the boxes are read after a session that ended', async () => {
    const onSignedOut = vi.fn();
    draw(
      <AddClientPage
        api={{ operatorBoxes: () => Promise.reject(new ApiError(401)) } as unknown as Api}
        onSignedOut={onSignedOut}
      />,
    );

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
  });
});
