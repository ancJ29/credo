import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DEMO_CODE } from '@credo/shared/demo';
import { openApp } from '../../../tests/open';
import { pngOfSide } from '../../../tests/png';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { logoSet, svgUrl } from '../../logoSet';

vi.mock('../../icons', async (original) => ({
  ...(await original<typeof import('../../icons')>()),
  drawSvg: (_drawing: string, side: number) => Promise.resolve(pngOfSide(side)),
}));

const words = DICTIONARIES.vi.settings;
const BRANDING = `/operator/clients/${DEMO_CODE}/branding`;
const user = userEvent.setup({ delay: null });
const KINDS = ['logo', 'logo-on-colour', 'tab-icon', 'app-icon'] as const;

const open = async (override?: NonNullable<Parameters<typeof openApp>[1]>['override']) => {
  const opened = openApp(BRANDING, { operator: true, language: 'vi', override });
  await user.click(await screen.findByRole('button', { name: words.logoMaker.open }));
  return opened;
};
const use = () => user.click(screen.getByRole('button', { name: words.logoMaker.use }));
const sentKinds = (api: Awaited<ReturnType<typeof open>>['api']) =>
  api.setClientPicture.mock.calls.map((call) => call[1]);

describe('the logo maker on a client’s Branding in the console', () => {
  it('saves the set one picture after another, each over the version read, and the page then shows the new pictures', async () => {
    const { api } = await open();
    const read = (await api.getClientSettings.mock.results[0]?.value) as {
      pictures: Record<string, { version: string } | null>;
    };

    await use();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentKinds(api)).toEqual(KINDS);
    api.setClientPicture.mock.calls.forEach((call, i) => {
      expect(call[0]).toBe(DEMO_CODE);
      expect(call[3]).toBe(read.pictures[KINDS[i]]?.version || null);
    });
    const set = logoSet('M', '#3e618c');
    expect(api.setClientPicture.mock.calls[0][2]).toBe(svgUrl(set.logo));
    expect(api.setClientPicture.mock.calls[2][2]).toBe(pngOfSide(64));
    expect(api.setClientPicture.mock.calls[3][4]).toBe(pngOfSide(192));
    const field = (await screen.findByText(words.logoOnColour, { selector: 'p' })).parentElement!;
    expect(field.querySelector('img')!.getAttribute('src')).toBe(svgUrl(set.onColour));
  });

  it('says which picture was not saved where the third fails, keeps the first two, and the next press sends only the last two', async () => {
    let sent = 0;
    const { api } = await open((spied, original) =>
      spied.setClientPicture.mockImplementation(async (...args) => {
        if (++sent === 3) throw new ApiError(503);
        return original.setClientPicture(...args);
      }),
    );

    await use();

    expect(
      await screen.findByText(
        `${words.logoMaker.notSaved.replace('{{picture}}', words.tabIcon)} ${words.saveFailed}`,
      ),
    ).toBeTruthy();
    expect(sentKinds(api)).toEqual(['logo', 'logo-on-colour', 'tab-icon']);
    await use();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(sentKinds(api)).toEqual(['logo', 'logo-on-colour', 'tab-icon', 'tab-icon', 'app-icon']);
  });

  it('says a 400 as refused, a picture over a newer version as a conflict, and a 403 as a failure', async () => {
    const { api } = await open();

    api.setClientPicture.mockRejectedValueOnce(new ApiError(400));
    await use();
    expect(
      await screen.findByText(
        `${words.logoMaker.notSaved.replace('{{picture}}', words.logo)} ${words.saveRefused}`,
      ),
    ).toBeTruthy();

    api.setClientPicture.mockResolvedValueOnce({ kind: 'conflict', doc: null });
    await use();
    expect(
      await screen.findByText(
        `${words.logoMaker.notSaved.replace('{{picture}}', words.logo)} ${words.conflict}`,
      ),
    ).toBeTruthy();

    api.setClientPicture.mockRejectedValueOnce(new ApiError(403));
    await use();
    expect(
      await screen.findByText(
        `${words.logoMaker.notSaved.replace('{{picture}}', words.logo)} ${words.saveFailed}`,
      ),
    ).toBeTruthy();
  });

  it('is not on the company’s own Branding page', async () => {
    openApp('/settings/branding', { language: 'vi' });

    await screen.findByText(words.pictures);
    expect(screen.queryByRole('button', { name: words.logoMaker.open })).toBeNull();
  });
});
