import { NO_PICTURES, type PictureKind, type TenantConfig } from '@credo/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { pngOfSide } from '../../tests/png';
import { draw } from '../../tests/render';
import type { SetEnd, SetPicture } from '../groupPage';
import { DICTIONARIES } from '../i18n';
import { logoSet, svgUrl } from '../logoSet';
import { Settings } from './Settings';

const user = userEvent.setup({ delay: null });
const words = DICTIONARIES.vi.settings;

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#3e618c',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};

const drawn = vi.fn((_drawing: string, side: number) => Promise.resolve(pngOfSide(side)));

const saved = (set: SetPicture[]): Promise<SetEnd> =>
  Promise.resolve({ saved: set.map((one) => one.kind) });

const open = async (
  more: {
    onLogoSet?: (set: SetPicture[]) => Promise<SetEnd>;
    pictures?: object;
    beforeOpen?: () => Promise<void>;
  } = {},
) => {
  const onLogoSet = more.onLogoSet ?? vi.fn(saved);
  draw(
    <Settings
      status="ready"
      group="branding"
      config={config}
      outcome={null}
      saving={false}
      onSave={vi.fn()}
      onRetry={vi.fn()}
      onReload={vi.fn()}
      pictures={(more.pictures ?? NO_PICTURES) as typeof NO_PICTURES}
      onPicture={vi.fn()}
      pictureOutcome={null}
      onLogoSet={onLogoSet}
      drawSvg={drawn}
    />,
    'vi',
  );
  await screen.findByRole('button', { name: words.logoMaker.open });
  await more.beforeOpen?.();
  await user.click(screen.getByRole('button', { name: words.logoMaker.open }));
  return { onLogoSet, window: await screen.findByRole('dialog') };
};
const use = () => screen.getByRole('button', { name: words.logoMaker.use });
const letterBox = () =>
  within(screen.getByRole('dialog')).getByLabelText<HTMLInputElement>(words.markLetters);

describe('the logo maker’s window', () => {
  it('opens with the first letter of the name and the page’s colour, and no line of replacing where the company has no picture', async () => {
    const { window } = await open();

    expect(letterBox().value).toBe('M');
    expect(within(window).getByLabelText<HTMLInputElement>(words.colour).value).toBe('#3e618c');
    expect(within(window).queryByText(words.logoMaker.replaces)).toBeNull();
  });

  it('opens with no letter for a company whose name box was emptied, and draws the set of none', async () => {
    const { onLogoSet } = await open({
      beforeOpen: () => user.clear(screen.getByLabelText(new RegExp(`^${words.name}`))),
    });

    expect(letterBox().value).toBe('');
    await user.click(use());
    expect(onLogoSet).not.toHaveBeenCalled();
  });

  it('is a wide window whose palette keeps two to a row, while the page’s own palette stays at three', async () => {
    const { window } = await open();

    expect(window.closest('.mantine-Modal-root')!.getAttribute('style')).toContain('840px');
    expect(within(window).getByRole('radiogroup').className).toContain('paletteTwo');
    expect(
      screen.getAllByRole('radiogroup').filter((group) => !window.contains(group))[0].className,
    ).not.toContain('paletteTwo');
  });

  it('closes by “Hủy” in its foot, and sends nothing', async () => {
    const { onLogoSet, window } = await open();

    await user.click(within(window).getByRole('button', { name: DICTIONARIES.vi.parts.cancel }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onLogoSet).not.toHaveBeenCalled();
  });

  it('says that the pictures stored will be replaced', async () => {
    const { window } = await open({
      pictures: { logo: { address: svgUrl(logoSet('M', '#3e618c').logo), version: 'v1' } },
    });

    expect(within(window).getByText(words.logoMaker.replaces)).toBeTruthy();
  });

  it('draws the PNGs from the set’s SVGs at 64, 512 and 192 and sends the four pictures in the table’s order, closing when all are saved', async () => {
    drawn.mockClear();
    const { onLogoSet } = await open();

    await user.click(use());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const set = logoSet('M', '#3e618c');
    expect(drawn.mock.calls).toEqual([
      [set.tab, 64],
      [set.app, 512],
      [set.app, 192],
    ]);
    expect(onLogoSet).toHaveBeenCalledWith([
      { kind: 'logo', picture: svgUrl(set.logo) },
      { kind: 'logo-on-colour', picture: svgUrl(set.onColour) },
      { kind: 'tab-icon', picture: pngOfSide(64) },
      { kind: 'app-icon', picture: pngOfSide(512), small: pngOfSide(192) },
    ]);
  });

  it('changes the set with the letter and the colour, a mark read plain, and never the page’s brand colour', async () => {
    const { onLogoSet, window } = await open();

    await user.clear(letterBox());
    await user.type(letterBox(), 'ă');
    const code = within(window).getByLabelText<HTMLInputElement>(words.colour);
    await user.clear(code);
    await user.type(code, '#2f7d6d');
    await user.click(use());

    await waitFor(() => expect(onLogoSet).toHaveBeenCalled());
    const set = logoSet('A', '#2f7d6d');
    expect(vi.mocked(onLogoSet).mock.calls[0][0][0]).toEqual({
      kind: 'logo',
      picture: svgUrl(set.logo),
    });
    expect(config.colour).toBe('#3e618c');
  });

  it('picks a stock palette’s colour for the set', async () => {
    const { onLogoSet, window } = await open();

    await user.click(within(window).getAllByRole('radio')[1]);
    await user.click(use());

    await waitFor(() => expect(onLogoSet).toHaveBeenCalled());
    expect(vi.mocked(onLogoSet).mock.calls[0][0][0].picture).not.toBe(
      svgUrl(logoSet('M', '#3e618c').logo),
    );
  });

  it('starts each opening fresh: a set saved once is sent again at the next opening', async () => {
    const { onLogoSet } = await open();
    await user.click(use());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: words.logoMaker.open }));
    await user.click(use());

    await waitFor(() => expect(onLogoSet).toHaveBeenCalledTimes(2));
    expect(vi.mocked(onLogoSet).mock.calls[1][0]).toHaveLength(4);
  });

  it('starts from the page’s colour and name as they are when it opens', async () => {
    const { window } = await open({
      beforeOpen: async () => {
        const code = screen.getByLabelText<HTMLInputElement>(words.colour);
        await user.clear(code);
        await user.type(code, '#2f7d6d');
        const name = screen.getByLabelText<HTMLInputElement>(/^Tên công ty/);
        await user.clear(name);
        await user.type(name, 'Zeta');
      },
    });

    expect(within(window).getByLabelText<HTMLInputElement>(words.colour).value).toBe('#2f7d6d');
    expect(letterBox().value).toBe('Z');
  });

  it('is held while the set is saved: no close by a press outside or Escape, then closed by its own act', async () => {
    let finish: (end: SetEnd) => void = () => undefined;
    const { window } = await open({
      onLogoSet: () => new Promise<SetEnd>((resolve) => (finish = resolve)),
    });

    await user.click(use());
    await waitFor(() => expect(finish).not.toBe(undefined));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(within(window).queryByRole('button', { name: DICTIONARIES.vi.parts.close })).toBeNull();
    finish({ saved: ['logo', 'logo-on-colour', 'tab-icon', 'app-icon'] });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('holds the letter, the palette and the colour’s code while the set is saved, and opens them again after a stop, the letter as it was', async () => {
    let finish: (end: SetEnd) => void = () => undefined;
    const { window } = await open({
      onLogoSet: () => new Promise<SetEnd>((resolve) => (finish = resolve)),
    });
    const code = () => within(window).getByLabelText<HTMLInputElement>(words.colour);
    const radios = () => within(window).getAllByRole<HTMLInputElement>('radio');
    expect(letterBox().disabled).toBe(false);

    await user.click(use());
    await waitFor(() => expect(letterBox().disabled).toBe(true));
    expect(code().disabled).toBe(true);
    expect(radios().length).toBeGreaterThan(0);
    expect(radios().every((radio) => radio.disabled)).toBe(true);

    finish({
      saved: ['logo', 'logo-on-colour'],
      stopped: { kind: 'tab-icon', outcome: 'failed' },
    });
    await screen.findByText(
      `${words.logoMaker.notSaved.replace('{{picture}}', words.tabIcon)} ${words.saveFailed}`,
    );
    expect(letterBox().disabled).toBe(false);
    expect(code().disabled).toBe(false);
    expect(radios().some((radio) => radio.disabled)).toBe(false);
    expect(letterBox().value).toBe('M');
  });

  it('refuses a character with no drawing and an empty box under it, and sends nothing, a submit included', async () => {
    const { onLogoSet } = await open();

    await user.clear(letterBox());
    expect(screen.getByText(words.logoMaker.letterNone)).toBeTruthy();
    expect((use() as HTMLButtonElement).disabled).toBe(true);
    await user.type(letterBox(), '@');
    fireEvent.submit(letterBox().closest('form')!);
    expect(screen.getByText(words.logoMaker.letterNone)).toBeTruthy();

    expect(onLogoSet).not.toHaveBeenCalled();
  });

  it('keeps the window and says which picture was not saved where the set stops at the third, and the next press sends only the last two', async () => {
    const stops = vi
      .fn<(set: SetPicture[]) => Promise<SetEnd>>()
      .mockResolvedValueOnce({
        saved: ['logo', 'logo-on-colour'],
        stopped: { kind: 'tab-icon', outcome: 'failed' },
      })
      .mockImplementation(saved);
    await open({ onLogoSet: stops });

    await user.click(use());

    expect(
      await screen.findByText(
        `${words.logoMaker.notSaved.replace('{{picture}}', words.tabIcon)} ${words.saveFailed}`,
      ),
    ).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(use());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(stops.mock.calls[1][0].map((one) => one.kind)).toEqual(['tab-icon', 'app-icon']);
  });

  it('starts the set again from the first picture once the letter changes after a stop', async () => {
    const stops = vi
      .fn<(set: SetPicture[]) => Promise<SetEnd>>()
      .mockResolvedValueOnce({
        saved: ['logo'],
        stopped: { kind: 'logo-on-colour', outcome: 'refused' },
      })
      .mockImplementation(saved);
    await open({ onLogoSet: stops });

    await user.click(use());
    await screen.findByText(new RegExp(words.saveRefused));
    await user.clear(letterBox());
    await user.type(letterBox(), 'B');
    await user.click(use());

    await waitFor(() => expect(stops).toHaveBeenCalledTimes(2));
    expect(stops.mock.calls[1][0].map((one) => one.kind)).toEqual<PictureKind[]>([
      'logo',
      'logo-on-colour',
      'tab-icon',
      'app-icon',
    ]);
  });

  it('says a conflict as a picture’s save has it', async () => {
    await open({
      onLogoSet: () =>
        Promise.resolve({ saved: [], stopped: { kind: 'logo', outcome: 'conflict' } }),
    });

    await user.click(use());

    expect(await screen.findByText(new RegExp(words.conflict.slice(0, 20)))).toBeTruthy();
  });

  it('says so and sends nothing where a PNG cannot be drawn, or is not the side its kind asks', async () => {
    const { onLogoSet } = await open();
    drawn.mockRejectedValueOnce(new Error('no canvas'));

    await user.click(use());
    expect(await screen.findByText(words.logoMaker.drawFailed)).toBeTruthy();

    drawn.mockImplementationOnce(() => Promise.resolve('data:image/png;base64,AAAA'));
    await user.click(use());
    expect(await screen.findByText(words.logoMaker.tooLarge)).toBeTruthy();
    expect(onLogoSet).not.toHaveBeenCalled();
  });

  it('draws no button where the page gives no way to save a set', async () => {
    draw(
      <Settings
        status="ready"
        group="branding"
        config={config}
        outcome={null}
        saving={false}
        onSave={vi.fn()}
        onRetry={vi.fn()}
        onReload={vi.fn()}
        pictures={NO_PICTURES}
        onPicture={vi.fn()}
        pictureOutcome={null}
      />,
      'vi',
    );

    await screen.findByText(words.pictures);
    expect(screen.queryByRole('button', { name: words.logoMaker.open })).toBeNull();
  });
});
