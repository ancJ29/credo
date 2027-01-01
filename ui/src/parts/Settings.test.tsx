import { MAX_LOGO_BYTES, NO_PICTURES, type TenantConfig } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { themeOf } from '../design-system/appTheme';
import { WIDTHS } from '../design-system/tokens';
import { PALETTES } from '../design-system/palettes';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { OnlySection } from './sectionBack';
import { Settings } from './Settings';
import { choose, optionsOf } from '../../tests/choose';
import { atWidth, backToWide } from '../../tests/width';

const user = userEvent.setup({ delay: null });

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};

type Props = Parameters<typeof Settings>[0];

const props = (more: Partial<Props> = {}): Props => ({
  status: 'ready',
  group: 'branding',
  config,
  outcome: null,
  saving: false,
  onSave: vi.fn(),
  onRetry: vi.fn(),
  onReload: vi.fn(),
  pictures: NO_PICTURES,
  onPicture: vi.fn(),
  pictureOutcome: null,
  ...more,
});

const words = DICTIONARIES.en.settings;
const wordsVi = DICTIONARIES.vi.settings;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const palettesIn = (dictionary: typeof words) =>
  PALETTES.map((palette) => dictionary.palettes[palette.name]);

const checked = () =>
  screen.getAllByRole<HTMLInputElement>('radio').filter((radio) => radio.checked);

const save = () => screen.getByRole('button', { name: words.save });
/** A picture tile by its label: the row the picture, the label, the buttons and the message sit in. */
const field = (label: string) => screen.getByText(label).parentElement!;

describe('Settings under another screen’s head', () => {
  const head = {
    title: 'Hoa Sen › Branding',
    back: { href: '/operator/clients/hoa-sen', children: 'Hoa Sen' },
  };

  it('draws its title and way back in place of the group’s name and the way back to Settings, while it loads too', () => {
    const { unmount } = draw(<Settings {...props({ head })} />);

    expect(screen.getByRole('heading', { name: head.title })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hoa Sen' }).getAttribute('href')).toBe(head.back.href);
    expect(screen.queryByRole('link', { name: words.title })).toBeNull();
    expect(screen.queryByRole('heading', { name: words.group.branding.name })).toBeNull();
    unmount();

    draw(<Settings {...props({ head, status: 'loading' })} />);
    expect(screen.getByRole('heading', { name: head.title })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Hoa Sen' })).toBeTruthy();
  });
});

describe('Settings’ landing, by the groups the company is shown', () => {
  const card = (group: 'branding' | 'languages') =>
    screen.queryByRole('link', { name: new RegExp(words.group[group].name) });

  it('draws every group where none is given, as the operator’s page and the gallery do', () => {
    draw(<Settings {...props({ group: null })} />);

    expect(card('branding')).toBeTruthy();
    expect(card('languages')).toBeTruthy();
  });

  it('leaves out a group set not shown, and keeps the rest', () => {
    const shown = {
      branding: true,
      languages: false,
      staff: true,
      customers: true,
      orders: true,
      deliveries: true,
      reconcile: true,
      products: true,
      prices: true,
      stock: true,
      flow: true,
    };
    const { unmount } = draw(<Settings {...props({ group: null, shown })} />);

    expect(card('branding')).toBeTruthy();
    expect(card('languages')).toBeNull();
    unmount();

    draw(
      <Settings
        {...props({ group: null, shown: { ...shown, branding: false, languages: true } })}
      />,
    );
    expect(card('branding')).toBeNull();
    expect(card('languages')).toBeTruthy();
  });

  it('draws the prices’ card only where credo opens Selling prices, as every other section', () => {
    draw(
      <Settings
        {...props({
          group: null,
          shown: {
            branding: false,
            languages: false,
            staff: false,
            customers: false,
            orders: false,
            deliveries: false,
            reconcile: false,
            products: false,
            prices: false,
            stock: false,
            flow: false,
          },
        })}
      />,
    );

    expect(screen.queryByRole('link', { name: new RegExp(words.group.prices.name) })).toBeNull();
    expect(card('branding')).toBeNull();
    expect(card('languages')).toBeNull();
  });
});

describe('Settings', () => {
  it('waits while the settings load', () => {
    draw(<Settings {...props({ status: 'loading' })} />);

    expect(screen.getByLabelText(DICTIONARIES.en.common.loading)).toBeTruthy();
    expect(screen.queryByLabelText(labelled(words.name))).toBeNull();
  });

  it('offers a retry when the settings did not load', async () => {
    const onRetry = vi.fn();
    draw(<Settings {...props({ status: 'failed', onRetry })} />);

    expect(screen.getByRole('alert').textContent).toBe(DICTIONARIES.en.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.common.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('A failed save says so and keeps what was typed', async () => {
    const p = props();
    const { rerender } = draw(<Settings {...p} />);
    const name = screen.getByLabelText<HTMLInputElement>(labelled(words.name));

    await userEvent.clear(name);
    await user.type(name, 'Minh Phát Sài Gòn');
    rerender(<Settings {...{ ...p, outcome: 'failed' as const }} />);

    expect(screen.getByRole('alert').textContent).toBe(words.saveFailed);
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.name)).value).toBe(
      'Minh Phát Sài Gòn',
    );
  });

  it('a save over a newer one offers the newer settings', async () => {
    const onReload = vi.fn();
    draw(<Settings {...props({ outcome: 'conflict', onReload })} />);

    await userEvent.click(screen.getByRole('button', { name: words.conflictReload }));

    expect(onReload).toHaveBeenCalledOnce();
  });

  it('a saved settings page says so, and a fresh one says nothing', () => {
    const { rerender } = draw(<Settings {...props({ outcome: 'saved' })} />);
    expect(screen.getByRole('status').textContent).toBe(words.savedMark);
    expect(screen.getByRole('status').className).toContain('mantine-Alert-root');

    rerender(<Settings {...props()} />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a save ended for a group that keeps its own record changes no draft', () => {
    const { rerender } = draw(<Settings {...props({ group: 'orders' })} />);

    rerender(<Settings {...props({ group: 'orders', outcome: 'saved' })} />);

    expect(screen.getByText(DICTIONARIES.en.forbidden.text)).toBeTruthy();
  });

  it('sends the stored settings with the group’s change', async () => {
    const onSave = vi.fn();
    draw(<Settings {...props({ onSave })} />);

    await userEvent.clear(screen.getByLabelText(labelled(words.name)));
    await user.type(screen.getByLabelText(labelled(words.name)), 'New name');
    await userEvent.click(save());

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...config, name: 'New name' });
  });

  /** Two groups each hold a change: the name in Branding, English off in Languages; Branding is open at the end. */
  const twoChanges = async () => {
    const onSave = vi.fn();
    const drawn = draw(<Settings {...props({ onSave })} />);
    await userEvent.clear(screen.getByLabelText(labelled(words.name)));
    await user.type(screen.getByLabelText(labelled(words.name)), 'New name');
    drawn.rerender(<Settings {...props({ onSave, group: 'languages' })} />);
    await userEvent.click(screen.getByRole('checkbox', { name: LANGUAGE_NAMES.en }));
    drawn.rerender(<Settings {...props({ onSave })} />);
    return { onSave, drawn };
  };
  /** Whether a group's card on the landing carries the unsaved mark. */
  const marked = (drawn: ReturnType<typeof draw>, group: 'branding' | 'languages', config = {}) => {
    drawn.rerender(<Settings {...props({ group: null, ...config })} />);
    const card = screen.getByRole('link', { name: new RegExp(words.group[group].name) });
    return card.textContent?.includes(words.unsaved);
  };
  const languageBox = () =>
    screen.getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.en });

  it('a save sends only the open group’s change and the other group’s change stays, in its form and its card', async () => {
    const { onSave, drawn } = await twoChanges();

    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...config, name: 'New name' });

    // the page now hands the saved settings back, without making the form again
    const stored = { ...config, name: 'New name' };
    drawn.rerender(<Settings {...props({ onSave, config: stored, group: 'languages' })} />);
    expect(languageBox().checked).toBe(false);
    expect(marked(drawn, 'languages', { config: stored })).toBe(true);
    expect(marked(drawn, 'branding', { config: stored })).toBe(false);
  });

  it('Undo takes back only the open group’s change', async () => {
    const { drawn } = await twoChanges();

    await userEvent.click(screen.getByRole('button', { name: words.undo }));
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.name)).value).toBe(config.name);
    expect(marked(drawn, 'branding')).toBe(false);
    expect(marked(drawn, 'languages')).toBe(true);

    drawn.rerender(<Settings {...props({ group: 'languages' })} />);
    expect(languageBox().checked).toBe(false);
  });

  it('the bar names how many fields changed, in which group, and which', async () => {
    draw(<Settings {...props()} />);

    await user.type(screen.getByLabelText(labelled(words.name)), 'x');
    const bar = screen.getByTestId('save-bar');
    expect(within(bar).getByText(words.dirty.replace('{{count}}', '1'))).toBeTruthy();
    expect(within(bar).getByRole('button', { name: words.undo })).toBeTruthy();

    await user.type(screen.getByLabelText(words.description), 'y');
    expect(within(bar).getByText(words.dirtyMany.replace('{{count}}', '2'))).toBeTruthy();
  });

  it('refuses a save without a name, or with a colour that is not #rrggbb', async () => {
    draw(<Settings {...props()} />);
    expect(screen.queryByRole('button', { name: words.save })).toBeNull();

    await userEvent.clear(screen.getByLabelText(labelled(words.name)));
    expect(save().hasAttribute('disabled')).toBe(true);
    await user.type(screen.getByLabelText(labelled(words.name)), 'Name');
    expect(save().hasAttribute('disabled')).toBe(false);

    await userEvent.clear(screen.getByLabelText(words.colour));
    await user.type(screen.getByLabelText(words.colour), '#12');
    expect(save().hasAttribute('disabled')).toBe(true);
  });

  it('the default language cannot be turned off, and the default lists only the languages in use', async () => {
    const onSave = vi.fn();
    draw(<Settings {...props({ onSave, group: 'languages' })} />);

    const vi_ = screen.getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.vi });
    expect(vi_.disabled).toBe(true);

    await userEvent.click(screen.getByRole('checkbox', { name: LANGUAGE_NAMES.en }));
    expect(
      await optionsOf(userEvent, screen.getByRole('combobox', { name: words.defaultLanguage })),
    ).toEqual([LANGUAGE_NAMES.vi]);
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({ ...config, languages: ['vi'] });
  });

  it('holds the default language’s box to the width of a field, not the page’s', () => {
    draw(<Settings {...props({ group: 'languages' })} />);

    expect(
      screen
        .getByRole('combobox', { name: words.defaultLanguage })
        .closest<HTMLElement>('[style*="max-width"]')?.style.maxWidth,
    ).toContain(`${WIDTHS.field / 16}rem `);
  });

  it('a new default frees the old one to be turned off, and holds itself', async () => {
    draw(<Settings {...props({ group: 'languages' })} />);

    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.defaultLanguage }),
      LANGUAGE_NAMES.en,
    );

    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.en }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.vi }).disabled,
    ).toBe(false);
  });

  it('on a phone folds the languages in use and the default, each line saying which', () => {
    atWidth('phone');
    draw(<Settings {...props({ group: 'languages' })} />);

    const inUse = screen.getByRole('button', { name: words.languages });
    const byDefault = screen.getByRole('button', { name: words.defaultLanguage });
    expect(inUse.getAttribute('aria-expanded')).toBe('false');
    expect(inUse.textContent).toContain('Tiếng Việt, English');
    expect(byDefault.textContent).toContain('Tiếng Việt');
  });

  it('picks the default among the languages offered', async () => {
    const onSave = vi.fn();
    draw(<Settings {...props({ onSave, group: 'languages' })} />);

    await choose(
      userEvent,
      screen.getByRole('combobox', { name: words.defaultLanguage }),
      LANGUAGE_NAMES.en,
    );
    await userEvent.click(save());

    expect(onSave).toHaveBeenCalledWith({ ...config, defaultLanguage: 'en' });
  });

  it('draws the two pictures of the Pictures block as the reply names them, each with its choose and remove', () => {
    draw(
      <Settings
        {...props({
          pictures: {
            logo: { address: '/api/a', version: 't' },
            'logo-on-colour': null,
            'tab-icon': null,
            'app-icon': null,
          },
        })}
      />,
    );

    const logo = field(words.logo);
    expect(logo.querySelector('img')?.getAttribute('src')).toBe('/api/a');
    expect(within(logo).getByRole('button', { name: words.logoRemove })).toBeTruthy();
    const light = field(words.logoOnColour);
    expect(light.querySelector('img')).toBeNull();
    expect(within(light).getByRole('img', { name: words.logoOnColourNone })).toBeTruthy();
    expect(within(light).getByRole('button', { name: words.logoOnColourChoose })).toBeTruthy();
    expect(within(light).queryByRole('button', { name: words.logoOnColourRemove })).toBeNull();
  });

  it('a chosen image is told at once, by its kind, as a data URL, and a remove as none; the draft is as it was', async () => {
    const onPicture = vi.fn();
    const onSave = vi.fn();
    draw(
      <Settings
        {...props({
          onPicture,
          onSave,
          pictures: {
            logo: { address: '/api/a', version: 't' },
            'logo-on-colour': null,
            'tab-icon': null,
            'app-icon': null,
          },
        })}
      />,
    );
    const inputs = document.querySelectorAll<HTMLInputElement>('input[type=file]');

    await userEvent.upload(inputs[1], new File(['x'], 'light.png', { type: 'image/png' }));
    await waitFor(() => expect(onPicture).toHaveBeenCalledTimes(1));
    expect(onPicture).toHaveBeenCalledWith(
      'logo-on-colour',
      expect.stringMatching(/^data:image\/png;base64,/),
    );
    await userEvent.upload(inputs[0], new File(['x'], 'logo.png', { type: 'image/png' }));
    await waitFor(() => expect(onPicture).toHaveBeenCalledTimes(2));
    expect(onPicture).toHaveBeenLastCalledWith(
      'logo',
      expect.stringMatching(/^data:image\/png;base64,/),
    );
    await userEvent.click(
      within(field(words.logo)).getByRole('button', { name: words.logoRemove }),
    );
    expect(onPicture).toHaveBeenLastCalledWith('logo', null);
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a file over the limit or not an image is refused at the chooser, under its own field, in either language, and told to no one', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onPicture = vi.fn();
    const { unmount } = draw(<Settings {...props({ onPicture })} />);
    const input = (at: number) =>
      document.querySelectorAll<HTMLInputElement>('input[type=file]')[at];

    await user.upload(
      input(1),
      new File([new Uint8Array(MAX_LOGO_BYTES + 1)], 'big.png', { type: 'image/png' }),
    );
    expect(within(field(words.logoOnColour)).getByRole('alert').textContent).toBe(
      words.logoTooLarge.replace('{{max}}', String(MAX_LOGO_BYTES / 1024)),
    );
    expect(within(field(words.logo)).queryByRole('alert')).toBeNull();
    await user.upload(input(0), new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    expect(within(field(words.logo)).getByRole('alert').textContent).toBe(words.logoNotImage);
    expect(onPicture).not.toHaveBeenCalled();
    unmount();

    draw(<Settings {...props()} />, 'vi');
    await user.upload(input(0), new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    expect((await screen.findByRole('alert')).textContent).toBe(wordsVi.logoNotImage);
  });

  it('a file of exactly the limit is taken and its refusal goes', async () => {
    const onPicture = vi.fn();
    draw(<Settings {...props({ onPicture })} />);
    const input = document.querySelectorAll<HTMLInputElement>('input[type=file]')[0];
    const choose = (bytes: number) =>
      userEvent.upload(input, new File([new Uint8Array(bytes)], 'logo.png', { type: 'image/png' }));

    await choose(MAX_LOGO_BYTES + 1);
    expect(await screen.findByRole('alert')).toBeTruthy();
    await choose(MAX_LOGO_BYTES);

    await waitFor(() => expect(onPicture).toHaveBeenCalledOnce());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a refusal at the chooser goes with the remove that follows it', async () => {
    const onPicture = vi.fn();
    draw(
      <Settings
        {...props({
          onPicture,
          pictures: { ...NO_PICTURES, logo: { address: '/api/a', version: 't' } },
        })}
      />,
    );
    const input = document.querySelectorAll<HTMLInputElement>('input[type=file]')[0];

    await userEvent.upload(
      input,
      new File([new Uint8Array(MAX_LOGO_BYTES + 1)], 'big.png', { type: 'image/png' }),
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    await userEvent.click(
      within(field(words.logo)).getByRole('button', { name: words.logoRemove }),
    );
    expect(onPicture).toHaveBeenLastCalledWith('logo', null);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a picture’s save says how it ended under its own field only', () => {
    const outcome = (
      kind: 'logo' | 'logo-on-colour',
      how: 'saved' | 'failed' | 'refused' | 'conflict',
    ) => draw(<Settings {...props({ pictureOutcome: { kind, outcome: how } })} />);
    const saved = outcome('logo-on-colour', 'saved');
    expect(within(field(words.logoOnColour)).getByRole('status').textContent).toBe(words.saved);
    expect(within(field(words.logo)).queryByRole('status')).toBeNull();
    saved.unmount();
    const failed = outcome('logo', 'failed');
    expect(within(field(words.logo)).getByRole('alert').textContent).toBe(words.saveFailed);
    failed.unmount();
    const refused = outcome('logo', 'refused');
    expect(within(field(words.logo)).getByRole('alert').textContent).toBe(words.saveRefused);
    refused.unmount();
    outcome('logo', 'conflict');
    expect(within(field(words.logo)).getByRole('alert').textContent).toContain(words.conflict);
  });

  it('the preview’s header and card wear the pictures of the reply, the header choosing as the app’s does', () => {
    draw(
      <Settings
        {...props({
          pictures: {
            logo: { address: '/api/a', version: 't' },
            'logo-on-colour': { address: '/api/b', version: 'u' },
            'tab-icon': null,
            'app-icon': null,
          },
        })}
      />,
    );

    expect(picture('card').querySelector('img')?.getAttribute('src')).toBe('/api/a');
    expect(picture('header').querySelector('img')?.getAttribute('src')).toBe('/api/b');
  });

  it('says a refused save was refused, in its own words', () => {
    draw(<Settings {...props({ outcome: 'refused' })} />);

    expect(screen.getByRole('alert').textContent).toBe(words.saveRefused);
  });

  it('ignores a file chooser closed without a file', () => {
    const onPicture = vi.fn();
    draw(<Settings {...props({ onPicture })} />);
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;

    input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(onPicture).not.toHaveBeenCalled();
    expect(screen.getByRole('img', { name: words.logoNone })).toBeTruthy();
  });

  it('shows the six palettes as one radio group named Palette, in the human’s order, in both languages', () => {
    const { unmount } = draw(<Settings {...props()} />);

    expect(screen.getByRole('radiogroup', { name: words.palette })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(
      PALETTES.map((palette) => palette.name),
    );
    expect(
      screen.getAllByRole<HTMLInputElement>('radio').map((radio) => radio.labels?.[0]?.textContent),
    ).toEqual(palettesIn(words));
    unmount();

    draw(<Settings {...props()} />, 'vi');
    expect(screen.getByRole('radiogroup', { name: wordsVi.palette })).toBeTruthy();
    expect(
      screen.getAllByRole<HTMLInputElement>('radio').map((radio) => radio.labels?.[0]?.textContent),
    ).toEqual(palettesIn(wordsVi));
  });

  it('puts a picked palette’s shade 7 in the colour field, checks it, and saves that colour', async () => {
    const onSave = vi.fn();
    draw(<Settings {...props({ onSave })} />);

    await userEvent.click(screen.getByRole('radio', { name: words.palettes.brick }));

    expect(screen.getByLabelText<HTMLInputElement>(words.colour).value).toBe('#9e2d20');
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: words.palettes.brick }).checked,
    ).toBe(true);
    expect(checked()).toHaveLength(1);
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...config, colour: '#9e2d20' });
  });

  it('checks the swatch whose shade 7 is typed, in any case, and none for any other colour', async () => {
    draw(<Settings {...props()} />);
    const colour = screen.getByLabelText(words.colour);
    expect(checked()).toHaveLength(0);

    await userEvent.clear(colour);
    await user.type(colour, '#854a00');
    expect(checked().map((radio) => radio.value)).toEqual(['bronze']);

    await userEvent.clear(colour);
    await user.type(colour, '#047857'.toUpperCase());
    expect(checked().map((radio) => radio.value)).toEqual(['emerald']);

    await userEvent.clear(colour);
    await user.type(colour, '#456956');
    expect(checked()).toHaveLength(0);
  });

  it('starts a new company on steel, checked', () => {
    draw(<Settings {...props({ config: { ...config, colour: '#3e618c' } })} />);

    expect(checked().map((radio) => radio.value)).toEqual(['steel']);
  });

  it('shows the three frame switches below the colour field, off when never set, in both languages', () => {
    const { unmount } = draw(<Settings {...props()} />);

    const names = [words.whiteHeader, words.whiteMenu, words.menuIcons];
    const switches = screen.getAllByRole<HTMLInputElement>('switch');
    expect(names.map((name) => screen.getByRole('switch', { name }))).toEqual(switches);
    expect(switches.map((one) => one.checked)).toEqual([false, false, false]);
    const colour = screen.getByLabelText(words.colour);
    expect(
      colour.compareDocumentPosition(switches[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    unmount();

    draw(<Settings {...props()} />, 'vi');
    expect(
      [wordsVi.whiteHeader, wordsVi.whiteMenu, wordsVi.menuIcons].map((name) =>
        screen.getByRole('switch', { name }),
      ),
    ).toEqual(screen.getAllByRole('switch'));
  });

  it('holds the three switches to the column, and the palette to its own width, apart from the window’s', () => {
    draw(<Settings {...props()} />);

    const switches = screen.getAllByRole('switch');
    expect(switches[0].closest<HTMLElement>('[style*="max-width"]')?.style.maxWidth).toContain(
      `${WIDTHS.column / 16}rem `,
    );
    const group = screen.getByRole('radiogroup', { name: words.palette });
    expect(group.parentElement?.className).toContain('paletteBox');
    expect(group.className).not.toContain('paletteTwo');
  });

  it('on a phone the remove act of a picture says the short word, named by the whole words', async () => {
    atWidth('phone');
    draw(
      <Settings
        {...props({
          pictures: { ...NO_PICTURES, logo: { address: '/api/a', version: 't' } },
        })}
      />,
    );

    await userEvent.click(await screen.findByRole('button', { name: words.pictures }));
    const remove = await screen.findByRole('button', { name: words.logoRemove });
    expect(remove.textContent).toBe(words.pictureRemoveShort);
    expect(remove.getAttribute('data-meaning')).toBe('quietDanger');
    backToWide();
  });

  it('sends each switch as set, apart from the others', async () => {
    const onSave = vi.fn();
    draw(<Settings {...props({ onSave })} />);

    await userEvent.click(screen.getByRole('switch', { name: words.whiteMenu }));
    await userEvent.click(save());
    expect(onSave).toHaveBeenLastCalledWith({ ...config, whiteMenu: true });

    await userEvent.click(screen.getByRole('switch', { name: words.whiteHeader }));
    await userEvent.click(screen.getByRole('switch', { name: words.menuIcons }));
    await userEvent.click(screen.getByRole('switch', { name: words.whiteMenu }));
    await userEvent.click(save());
    expect(onSave).toHaveBeenLastCalledWith({
      ...config,
      whiteHeader: true,
      menuIcons: true,
    });
  });
});

/** The preview's two pictures, as the page draws them. */
const picture = (which: 'header' | 'card') =>
  document.querySelector<HTMLElement>(`[data-preview="${which}"]`)!;
const scopeBrand = () =>
  document
    .querySelector<HTMLElement>('[data-colour-scope]')!
    .style.getPropertyValue('--mantine-color-brand-7');

describe('Settings in three blocks beside a preview', () => {
  it('Branding draws its fields in three titled blocks, Identity, Pictures, Color and frame, in that order, and the save only once a field changed, in both languages', async () => {
    const order = (dictionary: typeof words) => [
      dictionary.identity,
      dictionary.formattedNameAdvanced,
      dictionary.pictures,
      dictionary.frame,
    ];
    const { unmount } = draw(<Settings {...props()} />);
    const titles = () =>
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(titles().slice(0, 4)).toEqual(order(words));
    expect(screen.queryByRole('button', { name: words.save })).toBeNull();
    await user.type(screen.getByLabelText(labelled(words.name)), 'x');
    expect(screen.getAllByRole('button', { name: words.save })).toHaveLength(1);
    const block = (name: string) =>
      screen.getByRole('heading', { level: 3, name }).closest('section');
    expect(block(words.identity)?.contains(screen.getByLabelText(labelled(words.name)))).toBe(true);
    expect(block(words.frame)?.contains(screen.getByLabelText(words.colour))).toBe(true);
    expect(block(words.frame)?.querySelectorAll('[role="switch"]')).toHaveLength(3);
    expect(screen.queryByRole('heading', { name: words.languages })).toBeNull();
    unmount();

    draw(<Settings {...props()} />, 'vi');
    expect(titles().slice(0, 4)).toEqual(order(wordsVi));
  });

  it('Languages holds the languages block alone, with the checkboxes and the default', () => {
    draw(<Settings {...props({ group: 'languages' })} />);

    const block = (name: string) =>
      screen.getByRole('heading', { level: 3, name }).closest('section');
    expect(block(words.languages)?.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
    expect(
      block(words.defaultLanguage)?.contains(
        screen.getByRole('combobox', { name: words.defaultLanguage }),
      ),
    ).toBe(true);
    expect(screen.queryByLabelText(labelled(words.name))).toBeNull();
  });

  it('the preview’s header and card draw the name, the logo, the colour and the white header as typed and chosen, before any save', async () => {
    const onSave = vi.fn();
    draw(
      <Settings
        {...props({
          onSave,
          pictures: {
            logo: { address: '/api/a', version: 't' },
            'logo-on-colour': null,
            'tab-icon': null,
            'app-icon': null,
          },
        })}
      />,
    );
    expect(picture('header').textContent).toContain('Minh Phát');
    expect(picture('card').querySelector('img')?.getAttribute('src')).toBe('/api/a');
    expect(picture('header').getAttribute('data-white')).toBeNull();

    await userEvent.clear(screen.getByLabelText(labelled(words.name)));
    await user.type(screen.getByLabelText(labelled(words.name)), 'New name');
    await userEvent.clear(screen.getByLabelText(words.colour));
    await user.type(screen.getByLabelText(words.colour), '#9e2d20');
    await userEvent.click(screen.getByRole('switch', { name: words.whiteHeader }));

    expect(picture('header').textContent).toContain('New name');
    expect(picture('card').textContent).toContain('New name');
    expect(picture('header').getAttribute('data-white')).toBe('true');
    expect(scopeBrand()).toBe(themeOf('#9e2d20').colors?.['brand']?.[7]);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('while the colour field holds no #rrggbb the preview wears the saved colour', async () => {
    draw(<Settings {...props()} />);
    const saved = themeOf(config.colour).colors?.['brand']?.[7];
    expect(scopeBrand()).toBe(saved);

    await userEvent.clear(screen.getByLabelText(words.colour));
    await user.type(screen.getByLabelText(words.colour), '#12');
    expect(scopeBrand()).toBe(saved);
    await user.type(screen.getByLabelText(words.colour), '3456');
    expect(scopeBrand()).toBe(themeOf('#123456').colors?.['brand']?.[7]);
  });

  it('the preview is hidden from a reader and takes no focus: no heading, alert, status or header of its own', () => {
    draw(<Settings {...props()} />);

    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      words.group.branding.name,
      words.identity,
      words.formattedNameAdvanced,
      words.pictures,
      words.frame,
      words.preview,
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('banner')).toBeNull();
    for (const which of ['header', 'card'] as const) {
      expect(picture(which).getAttribute('aria-hidden')).toBe('true');
      expect(picture(which).hasAttribute('inert')).toBe(true);
    }
    // the name, the description and the colour; the formatted name is folded away
    expect(screen.getAllByRole('textbox').length).toBe(3);
  });
});

/** Opens the advanced fold of the Identity block and waits until the formatted name's box can be reached. */
const openFold = async () => {
  await userEvent.click(screen.getByRole('button', { name: words.formattedNameAdvanced }));
  await screen.findByRole('textbox', { name: words.formattedName });
};

const FORMATTED = '<b>Minh</b><br><span style="color:#1d3557">Phát</span>';

describe('Settings, the identity fields', () => {
  it('the Identity block holds the name and the description, and under the advanced fold the formatted name with its hint and preview', async () => {
    draw(<Settings {...props()} />);
    await openFold();

    expect(screen.getByRole('heading', { level: 3, name: words.identity })).toBeDefined();
    expect(screen.getByRole('textbox', { name: labelled(words.name) })).toBeDefined();
    expect(screen.getByRole('textbox', { name: words.formattedName })).toBeDefined();
    // the block's caption and the page's own preview heading are the same word
    expect(screen.getAllByText(words.formattedNamePreview).length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: words.description })).toBeDefined();
  });

  it('typing redraws the field’s preview and the preview’s header and card before any save, the description on the card', async () => {
    const onSave = vi.fn();
    draw(<Settings {...props({ onSave })} />);
    await openFold();

    await userEvent.click(screen.getByRole('textbox', { name: words.formattedName }));
    await userEvent.paste(FORMATTED);
    await user.type(screen.getByRole('textbox', { name: words.description }), 'Vật liệu');

    for (const where of [picture('header'), picture('card')])
      expect(where.querySelector('[aria-hidden="true"] b')?.textContent).toBe('Minh');
    expect(picture('card').textContent).toContain('Vật liệu');
    expect(picture('header').textContent).not.toContain('Vật liệu');
    expect(onSave).not.toHaveBeenCalled();

    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({
      ...config,
      formattedName: FORMATTED,
      description: 'Vật liệu',
    });
  });
});

describe('Settings, the tab icon and the phone-app icon', () => {
  const user = userEvent.setup({ applyAccept: false });
  const file = (type = 'image/png', size = 10) =>
    new File([new Uint8Array(size)], 'icon', { type });
  const input = (label: string) =>
    field(label).querySelector<HTMLInputElement>('input[type=file]')!;
  const drawn = (kind: 'tab-icon' | 'app-icon') => ({
    address: `/api/pictures/minh-phat/${kind}?v=v1`,
    version: '',
  });
  const held = {
    ...NO_PICTURES,
    'tab-icon': drawn('tab-icon'),
    'app-icon': drawn('app-icon'),
  };

  it('holds both icon fields beside the logos, the drawn one named where none is stored, and the preview wears the addresses', () => {
    draw(<Settings {...props({ pictures: held })} />);

    for (const label of [words.tabIcon, words.appIcon]) {
      const one = within(field(label));
      expect(one.getByRole('img', { name: words.iconDrawn })).toBeTruthy();
      expect(one.queryByRole('button', { name: /^Remove/ })).toBeNull();
      expect(one.getByRole('button', { name: /^Choose image/ })).toBeTruthy();
    }
    expect(document.querySelector('[data-preview="tab"] img')?.getAttribute('src')).toBe(
      '/api/pictures/minh-phat/tab-icon?v=v1',
    );
    expect(document.querySelector('[data-preview="home"] img')?.getAttribute('src')).toBe(
      '/api/pictures/minh-phat/app-icon?v=v1&size=192',
    );
    expect(screen.getByText(words.iconPreviewTab)).toBeTruthy();
    expect(screen.getByText(words.iconPreviewHome)).toBeTruthy();
  });

  it('a chosen icon is made by the browser and saved at once, the phone-app icon with its second size', async () => {
    const onPicture = vi.fn();
    const makeIcon = vi
      .fn()
      .mockResolvedValueOnce({ picture: 'data:image/png;base64,AAAA' })
      .mockResolvedValueOnce({
        picture: 'data:image/png;base64,BBBB',
        small: 'data:image/png;base64,CCCC',
      });
    draw(<Settings {...props({ pictures: held, onPicture, makeIcon })} />);

    const tab = file();
    await user.upload(input(words.tabIcon), tab);
    await waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(
        'tab-icon',
        'data:image/png;base64,AAAA',
        undefined,
      ),
    );
    expect(makeIcon).toHaveBeenLastCalledWith(tab, 'tab-icon');
    await user.upload(input(words.appIcon), file());
    await waitFor(() =>
      expect(onPicture).toHaveBeenLastCalledWith(
        'app-icon',
        'data:image/png;base64,BBBB',
        'data:image/png;base64,CCCC',
      ),
    );
  });

  it('refuses at the chooser a file that is no image, one over 200 KB, a phone-app icon under 512 and a file the browser cannot read, each under its own field', async () => {
    const onPicture = vi.fn();
    const makeIcon = vi
      .fn()
      .mockResolvedValueOnce('tooSmall')
      .mockRejectedValueOnce(new Error('unreadable'));
    draw(<Settings {...props({ pictures: held, onPicture, makeIcon })} />);
    const message = (label: string) => within(field(label)).getByRole('alert').textContent;

    await user.upload(input(words.tabIcon), file('text/plain'));
    expect(message(words.tabIcon)).toBe(words.logoNotImage);
    await user.upload(input(words.tabIcon), file('image/png', MAX_LOGO_BYTES + 1));
    expect(message(words.tabIcon)).toBe(
      words.logoTooLarge.replace('{{max}}', String(MAX_LOGO_BYTES / 1024)),
    );
    await user.upload(input(words.appIcon), file());
    await waitFor(() => expect(message(words.appIcon)).toBe(words.iconTooSmall));
    await user.upload(input(words.tabIcon), file());
    await waitFor(() => expect(message(words.tabIcon)).toBe(words.logoNotImage));
    expect(within(field(words.appIcon)).getAllByRole('alert')).toHaveLength(1);
    expect(onPicture).not.toHaveBeenCalled();
  });

  it('refuses at the chooser an icon the browser makes over 200 KB at either size, under its own field with its own word, and takes one at the limit', async () => {
    const onPicture = vi.fn();
    const url = (bytes: number) =>
      `data:image/png;base64,${'A'.repeat(Math.ceil(bytes / 3) * 4 - ((3 - (bytes % 3)) % 3))}${'='.repeat((3 - (bytes % 3)) % 3)}`;
    const small = { picture: url(10), small: url(MAX_LOGO_BYTES + 1) };
    const makeIcon = vi
      .fn()
      .mockResolvedValueOnce({ picture: url(MAX_LOGO_BYTES + 1) })
      .mockResolvedValueOnce(small)
      .mockResolvedValueOnce({ picture: url(MAX_LOGO_BYTES), small: url(MAX_LOGO_BYTES) });
    draw(<Settings {...props({ pictures: held, onPicture, makeIcon })} />);
    const message = (label: string) => within(field(label)).getByRole('alert').textContent;
    const tooLarge = words.iconTooLarge.replace('{{max}}', String(MAX_LOGO_BYTES / 1024));

    await user.upload(input(words.tabIcon), file());
    await waitFor(() => expect(message(words.tabIcon)).toBe(tooLarge));
    await user.upload(input(words.appIcon), file());
    await waitFor(() => expect(message(words.appIcon)).toBe(tooLarge));
    expect(onPicture).not.toHaveBeenCalled();
    await user.upload(input(words.appIcon), file());
    await waitFor(() => expect(onPicture).toHaveBeenCalledOnce());
    expect(within(field(words.appIcon)).queryByRole('alert')).toBeNull();
  });

  it('shows a stored icon with its remove, which sends none', async () => {
    const onPicture = vi.fn();
    const stored = { ...held, 'tab-icon': { address: '/api/t', version: 'tag' } };
    draw(<Settings {...props({ pictures: stored, onPicture })} />);

    expect(within(field(words.tabIcon)).queryByRole('img', { name: words.iconDrawn })).toBeNull();
    await user.click(
      within(field(words.tabIcon)).getByRole('button', { name: words.tabIconRemove }),
    );
    expect(onPicture).toHaveBeenLastCalledWith('tab-icon', null);
    expect(
      within(field(words.appIcon)).queryByRole('button', { name: words.appIconRemove }),
    ).toBeNull();
  });

  it('the phone-app icon’s remove sends none, and a missing address draws no picture', async () => {
    const onPicture = vi.fn();
    const stored = { ...held, 'app-icon': { address: '/api/a', version: 'tag' } };
    draw(<Settings {...props({ pictures: stored, onPicture })} />);
    await user.click(
      within(field(words.appIcon)).getByRole('button', { name: words.appIconRemove }),
    );
    expect(onPicture).toHaveBeenLastCalledWith('app-icon', null);
  });

  it('a reply that predates the icons names none, and the preview draws no address', () => {
    draw(<Settings {...props()} />);
    expect(document.querySelector('[data-preview="tab"] img')?.getAttribute('src')).toBeNull();
    expect(within(field(words.tabIcon)).getByRole('img', { name: words.iconDrawn })).toBeTruthy();
  });
});

/** Draws a test on a phone: every media query matches. */
const onPhone = async (test: () => Promise<void>) => {
  const original = window.matchMedia.bind(window);
  const phone = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query: string) => ({ ...original(query), matches: true }));
  try {
    await test();
  } finally {
    phone.mockRestore();
  }
};

describe('Settings, Branding on a phone folds its three sections', () => {
  it('draws Name and description, Images and Color and layout as closed folds, each with its grey line of what it holds', async () => {
    await onPhone(async () => {
      draw(
        <Settings
          {...props({ pictures: { ...NO_PICTURES, logo: { address: '/api/a', version: 't' } } })}
        />,
      );

      const identity = await screen.findByRole('button', { name: words.identity });
      expect(identity.getAttribute('aria-expanded')).toBe('false');
      expect(identity.textContent).toBe(`${words.identity}${config.name}`);
      const pictures = screen.getByRole('button', { name: words.pictures });
      expect(pictures.getAttribute('aria-expanded')).toBe('false');
      expect(pictures.textContent).toContain('Pictures uploaded: 1');
      const frame = screen.getByRole('button', { name: words.frame });
      expect(frame.getAttribute('aria-expanded')).toBe('false');
      // A colour that is none of the palettes is said by its code.
      expect(frame.textContent).toBe(`${words.frame}Color ${config.colour}`);

      await userEvent.click(identity);
      expect(await screen.findByLabelText(new RegExp(words.name))).toBeTruthy();
    });
  });

  it('says a palette’s colour by its name in the grey line, then each switch that is on by its name', async () => {
    await onPhone(async () => {
      const chosen = { ...config, colour: '#3e618c', whiteHeader: true, menuIcons: true };
      draw(<Settings {...props({ config: chosen })} />);

      const frame = await screen.findByRole('button', { name: words.frame });
      const said = [`Color ${words.palettes.steel}`, words.whiteHeader, words.menuIcons].join(
        ' · ',
      );
      expect(frame.textContent).toBe(`${words.frame}${said}`);
    });
  });

  it('opens the Images fold, and keeps it open, when a picture says it was refused', async () => {
    await onPhone(async () => {
      const shown = draw(<Settings {...props()} />);
      const fold = async () => screen.findByRole('button', { name: words.pictures });
      expect((await fold()).getAttribute('aria-expanded')).toBe('false');
      shown.rerender(
        <Settings {...props({ pictureOutcome: { kind: 'logo', outcome: 'refused' } })} />,
      );
      await waitFor(async () => expect((await fold()).getAttribute('aria-expanded')).toBe('true'));
      shown.rerender(<Settings {...props()} />);
      expect((await fold()).getAttribute('aria-expanded')).toBe('true');
    });
  });

  it('draws the same three sections, with no fold, from 768', async () => {
    draw(<Settings {...props()} />);
    expect(await screen.findByRole('heading', { name: words.identity })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.identity })).toBeNull();
  });
});

describe('Settings, Branding as the B mock draws it', () => {
  const marks = () => screen.queryAllByText(words.edited);

  it('marks each changed field "Edited" beside its label, and takes the mark off with Undo', async () => {
    draw(<Settings {...props()} />);
    expect(marks()).toHaveLength(0);

    await user.type(screen.getByLabelText(labelled(words.name)), 'x');
    await user.type(screen.getByLabelText(words.description), 'y');
    await userEvent.click(screen.getByRole('radio', { name: words.palettes.brick }));
    await userEvent.click(screen.getByRole('switch', { name: words.whiteMenu }));
    expect(marks()).toHaveLength(4);
    // the mark sits beside the label, so a field is still named by its label alone
    expect(screen.getByLabelText(labelled(words.name))).toBeTruthy();
    expect(screen.getByRole('switch', { name: words.whiteMenu })).toBeTruthy();

    await openFold();
    await user.type(screen.getByRole('textbox', { name: words.formattedName }), 'z');
    expect(marks()).toHaveLength(5);

    await userEvent.click(screen.getByRole('button', { name: words.undo }));
    expect(marks()).toHaveLength(0);
  });

  it('the preview says it holds unsaved changes while the form differs, and outlines the changed text', async () => {
    draw(<Settings {...props({ config: { ...config, description: 'Fast' } })} />);
    expect(screen.queryByText(words.previewChanged)).toBeNull();
    expect(picture('card').querySelector('[data-changed]')).toBeNull();

    await user.type(screen.getByLabelText(words.description), 's');
    expect(screen.getByText(words.previewChanged)).toBeTruthy();
    expect(picture('card').querySelector('[data-changed]')?.textContent).toBe('Fasts');

    await user.type(screen.getByLabelText(labelled(words.name)), 'x');
    expect(
      [...picture('card').querySelectorAll('[data-changed]')].map((one) => one.textContent),
    ).toEqual(['Minh Phátx', 'Fasts']);
  });

  it('draws the pictures as rows with the drawn mark, and no note under them whether any is stored or none', () => {
    const { unmount } = draw(<Settings {...props()} />);

    const tile = field(words.logo);
    expect(within(tile).getByRole('img', { name: words.logoNone }).textContent).toBe('M');
    expect(within(tile).getByRole('button', { name: words.logoChoose }).textContent).toBe(
      words.pictureChoose,
    );
    expect(screen.queryByText(/Chưa có ảnh nào|No images uploaded/)).toBeNull();
    unmount();

    draw(
      <Settings
        {...props({
          pictures: { ...NO_PICTURES, logo: { address: '/api/a', version: 't' } },
        })}
      />,
    );
    expect(screen.queryByText(/Chưa có ảnh nào|No images uploaded/)).toBeNull();
  });

  it('on a phone the buttons read "Choose" and the preview waits behind the title row’s act that opens it', async () => {
    await onPhone(async () => {
      draw(<Settings {...props()} />);

      await userEvent.click(await screen.findByRole('button', { name: words.pictures }));
      expect((await screen.findByRole('button', { name: words.logoChoose })).textContent).toBe(
        words.pictureChooseShort,
      );
      expect(document.querySelector('[data-preview]')).toBeNull();
      const act = screen.getByRole('button', { name: words.preview });
      expect(act.getAttribute('aria-haspopup')).toBe('dialog');

      await userEvent.click(act);
      expect(await screen.findByRole('dialog')).toBeTruthy();
      expect(picture('card').textContent).toContain('Minh Phát');
      expect(screen.queryByText(words.previewChanged)).toBeNull();

      await userEvent.click(screen.getByRole('button', { name: words.previewClose }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
  });

  it('on a tablet the preview waits behind the header’s act, and the pictures keep their long words', async () => {
    atWidth('rows');
    draw(<Settings {...props()} />);

    const act = await screen.findByRole('button', { name: words.preview });
    expect(document.querySelector('[data-preview]')).toBeNull();
    expect((await screen.findByRole('button', { name: words.logoChoose })).textContent).toBe(
      words.pictureChoose,
    );
    await userEvent.click(act);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(picture('card').textContent).toContain('Minh Phát');
  });

  it('on a phone with a way back the preview is the title row’s one act, and the saved mark stands under it; on another group no such act is drawn', async () => {
    await onPhone(async () => {
      const head = {
        title: 'Acme',
        back: { href: '/operator/clients/acme', children: 'Acme' },
      };
      const { rerender } = draw(<Settings {...props({ head, outcome: 'saved' })} />);

      const act = await screen.findByRole('button', { name: words.preview });
      expect(act.getAttribute('aria-haspopup')).toBe('dialog');
      expect(screen.getAllByRole('status').map((one) => one.textContent)).toEqual([
        words.savedMark,
      ]);
      expect(screen.getAllByRole('button', { name: words.preview })).toHaveLength(1);

      rerender(<Settings {...props({ head, group: 'languages', outcome: 'saved' })} />);
      expect(screen.queryByRole('button', { name: words.preview })).toBeNull();
      expect(screen.getAllByRole('status').map((one) => one.textContent)).toEqual([
        words.savedMark,
      ]);
    });
  });

  it('on a phone with no way back the preview’s act stands beside the saved mark, in the header’s own acts', async () => {
    await onPhone(async () => {
      draw(
        <OnlySection.Provider value>
          <Settings {...props({ outcome: 'saved' })} />
        </OnlySection.Provider>,
      );

      expect(await screen.findByRole('button', { name: words.preview })).toBeTruthy();
      expect(screen.getByRole('status').textContent).toBe(words.savedMark);
    });
  });

  it('on a phone the drawer says the preview holds unsaved changes', async () => {
    await onPhone(async () => {
      draw(<Settings {...props()} />);
      await user.type(screen.getByLabelText(labelled(words.name)), 'x');

      await userEvent.click(screen.getByRole('button', { name: words.preview }));
      expect(await screen.findByText(words.previewChanged)).toBeTruthy();
    });
  });

  it('says its words in Vietnamese too', async () => {
    draw(<Settings {...props()} />, 'vi');
    await user.type(screen.getByLabelText(labelled(wordsVi.name)), 'x');

    expect(screen.getByText(wordsVi.edited)).toBeTruthy();
    expect(screen.getByText(wordsVi.previewChanged)).toBeTruthy();
    expect(screen.getByLabelText(wordsVi.colour)).toBeTruthy();
  });
});
