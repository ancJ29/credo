import { type ConfigDoc, NO_PICTURES, type TenantConfig } from '@credo/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { useState } from 'react';
import { render } from '@testing-library/react';
import { Providers } from '../../frame/Providers';
import { draw } from '../../../tests/render';
import { ApiError, type Api } from '../../api';
import { atWidth } from '../../../tests/width';
import { FrameContext } from '../../frame/Shell';
import { PAGES } from '../../nav';
import { SettingsPage } from './SettingsPage';

import { DICTIONARIES, LANGUAGE_NAMES } from '../../i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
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

const doc: ConfigDoc = { config, version: 'v1', pictures: NO_PICTURES };

describe('a save the BFF refuses on the settings page', () => {
  it('A 401 signs the person out and also leaves the failed outcome on the page', async () => {
    const onSignedOut = vi.fn();
    const onForbidden = vi.fn();
    const api = { saveConfig: vi.fn().mockRejectedValue(new ApiError(401)) } as unknown as Api;
    draw(
      <SettingsPage
        api={api}
        doc={doc}
        onDoc={vi.fn()}
        onSignedOut={onSignedOut}
        onForbidden={onForbidden}
      />,
      'en',
      '/settings/branding',
    );
    await user.type(await screen.findByLabelText(starting(words.settings.name)), 'x');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect(onSignedOut).toHaveBeenCalledOnce();
    expect(onForbidden).not.toHaveBeenCalled();
    // The failed outcome after a 401 is the deliberate consequence of deciding a 403 once, in
    // `refusal`: the page no longer re-checks the 401 to withhold it, and the sign-out redraws
    // the app over this page anyway. Do not add a status check here to remove it.
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('a group credo hid meanwhile, found by a 403 on a save', () => {
  const hiddenNow: ConfigDoc = {
    ...doc,
    shown: {
      branding: false,
      languages: true,
      staff: true,
      customers: true,
      orders: true,
      deliveries: true,
      reconcile: true,
      products: true,
      prices: true,
      stock: true,
      flow: true,
    },
  };

  it('reads the settings again after a refused save and takes them, so the page can redraw without the group', async () => {
    const onDoc = vi.fn();
    const onForbidden = vi.fn();
    const getConfig = vi.fn().mockResolvedValue(hiddenNow);
    const api = {
      saveConfig: vi.fn().mockRejectedValue(new ApiError(403)),
      getConfig,
    } as unknown as Api;
    draw(
      <SettingsPage
        api={api}
        doc={doc}
        onDoc={onDoc}
        onSignedOut={vi.fn()}
        onForbidden={onForbidden}
      />,
      'en',
      '/settings/branding',
    );
    await user.type(await screen.findByLabelText(starting(words.settings.name)), 'x');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(onDoc).toHaveBeenCalledWith(hiddenNow));
    expect(getConfig).toHaveBeenCalledOnce();
    expect(onForbidden).toHaveBeenCalledOnce();
  });

  it('signs the person out where the settings read again after a refused save find the session ended', async () => {
    const onSignedOut = vi.fn();
    const api = {
      saveConfig: vi.fn().mockRejectedValue(new ApiError(403)),
      getConfig: vi.fn().mockRejectedValue(new ApiError(401)),
    } as unknown as Api;
    draw(
      <SettingsPage
        api={api}
        doc={doc}
        onDoc={vi.fn()}
        onSignedOut={onSignedOut}
        onForbidden={vi.fn()}
      />,
      'en',
      '/settings/branding',
    );
    await user.type(await screen.findByLabelText(starting(words.settings.name)), 'x');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
  });

  it('does the same after a refused picture, and keeps the page where it is if the read fails', async () => {
    const onDoc = vi.fn();
    const getConfig = vi.fn().mockRejectedValue(new ApiError(503));
    const api = {
      savePicture: vi.fn().mockRejectedValue(new ApiError(403)),
      getConfig,
    } as unknown as Api;
    draw(
      <SettingsPage
        api={api}
        doc={doc}
        onDoc={onDoc}
        onSignedOut={vi.fn()}
        onForbidden={vi.fn()}
      />,
      'en',
      '/settings/branding',
    );

    await userEvent.upload(
      document.querySelectorAll<HTMLInputElement>('input[type=file]')[1],
      new File(['x'], 'light.png', { type: 'image/png' }),
    );

    await waitFor(() => expect(getConfig).toHaveBeenCalledOnce());
    expect(onDoc).not.toHaveBeenCalled();
    expect(screen.getByLabelText(starting(words.settings.name))).toBeTruthy();
  });
});

describe('a picture saved at its choice on the settings page', () => {
  const png = () => new File(['x'], 'light.png', { type: 'image/png' });
  const held = {
    ...({ config, version: 'v1' } as const),
    pictures: {
      ...NO_PICTURES,
      'logo-on-colour': { address: '/api/pictures/minh/logo-on-colour?v=t', version: 't' },
    },
  };
  const page = (api: Partial<Api>, onDoc = vi.fn(), at: ConfigDoc = doc) =>
    draw(
      <SettingsPage
        api={api as Api}
        doc={at}
        onDoc={onDoc}
        onSignedOut={vi.fn()}
        onForbidden={vi.fn()}
      />,
      'en',
      '/settings/branding',
    );
  const light = () => screen.getByText(words.settings.logoOnColour).parentElement!.parentElement!;
  const choose = () =>
    userEvent.upload(document.querySelectorAll<HTMLInputElement>('input[type=file]')[1], png());

  it('sends the chosen image at once with the tag it was read at, takes the reply’s doc and says saved', async () => {
    const savePicture = vi.fn().mockResolvedValue({ kind: 'saved', doc: held });
    const onDoc = vi.fn();
    page({ savePicture }, onDoc);

    await choose();

    await waitFor(() => expect(onDoc).toHaveBeenCalledWith(held));
    expect(savePicture).toHaveBeenCalledExactlyOnceWith(
      'logo-on-colour',
      expect.stringMatching(/^data:image\/png;base64,/),
      null,
      undefined,
    );
    expect((await within(light()).findByRole('status')).textContent).toBe(words.settings.saved);
  });

  it('text typed and not saved stays across a picture’s save, which moves no version', async () => {
    const savePicture = vi.fn().mockResolvedValue({ kind: 'saved', doc: held });
    const { rerender } = page({ savePicture });
    const name = () => screen.getByLabelText<HTMLInputElement>(starting(words.settings.name));
    await user.type(name(), ' mới');

    await choose();
    await within(light()).findByRole('status');
    rerender(
      <SettingsPage
        api={{ savePicture } as unknown as Api}
        doc={held}
        onDoc={vi.fn()}
        onSignedOut={vi.fn()}
        onForbidden={vi.fn()}
      />,
    );

    expect(name().value).toBe('Minh Phát mới');
    expect(document.querySelector('[data-preview="header"] img')?.getAttribute('src')).toBe(
      held.pictures['logo-on-colour'].address,
    );
  });

  it('a remove sends none with the picture’s tag; a conflict shows the newer doc and says so', async () => {
    const savePicture = vi
      .fn()
      .mockResolvedValueOnce({ kind: 'conflict', doc: held })
      .mockResolvedValueOnce({ kind: 'conflict', doc: null });
    const onDoc = vi.fn();
    page({ savePicture }, onDoc, held);

    await userEvent.click(
      within(light()).getByRole('button', { name: words.settings.logoOnColourRemove }),
    );
    await waitFor(() => expect(onDoc).toHaveBeenCalledWith(held));
    expect(savePicture).toHaveBeenCalledWith('logo-on-colour', null, 't', undefined);
    expect((await within(light()).findByRole('alert')).textContent).toContain(
      words.settings.conflict,
    );
    await userEvent.click(
      within(light()).getByRole('button', { name: words.settings.logoOnColourRemove }),
    );
    await waitFor(() => expect(savePicture).toHaveBeenCalledTimes(2));
    expect(onDoc).toHaveBeenCalledTimes(1);
  });

  it('a refused picture says so, any other failure says it failed, a 401 signs out', async () => {
    const onSignedOut = vi.fn();
    const savePicture = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(400))
      .mockRejectedValueOnce(new ApiError(503))
      .mockRejectedValueOnce(new ApiError(401));
    draw(
      <SettingsPage
        api={{ savePicture } as unknown as Api}
        doc={doc}
        onDoc={vi.fn()}
        onSignedOut={onSignedOut}
        onForbidden={vi.fn()}
      />,
      'en',
      '/settings/branding',
    );

    await choose();
    expect((await within(light()).findByRole('alert')).textContent).toBe(
      words.settings.saveRefused,
    );
    await choose();
    await waitFor(() =>
      expect(within(light()).getByRole('alert').textContent).toBe(words.settings.saveFailed),
    );
    await choose();
    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
  });
});

/** Where the router stands, so a move the page makes can be read. */
function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

describe('the settings page, by the groups credo shows the company', () => {
  const NO_LANGUAGES = {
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
  const at = (path: string, held: ConfigDoc) =>
    render(
      <Providers colour="#2f7d6d" language="en" test>
        <MemoryRouter initialEntries={[path]}>
          <SettingsPage
            api={{} as Api}
            doc={held}
            onDoc={vi.fn()}
            onSignedOut={vi.fn()}
            onForbidden={vi.fn()}
          />
          <Where />
        </MemoryRouter>
      </Providers>,
    );
  const where = () => screen.getByTestId('where').textContent;
  const languages = () =>
    screen.queryByRole('link', { name: starting(words.settings.group.languages.name) });

  it('draws only the groups shown on the landing', () => {
    at('/settings', { ...doc, shown: NO_LANGUAGES });

    expect(
      screen.getByRole('link', { name: starting(words.settings.group.branding.name) }),
    ).toBeTruthy();
    expect(languages()).toBeNull();
  });

  it('sends the address of a group not shown to the landing, and opens one that is shown', async () => {
    const { unmount } = at('/settings/languages', { ...doc, shown: NO_LANGUAGES });

    await waitFor(() => expect(where()).toBe('/settings'));
    expect(languages()).toBeNull();
    unmount();

    at('/settings/branding', { ...doc, shown: NO_LANGUAGES });
    expect(where()).toBe('/settings/branding');
    expect(screen.getByLabelText(starting(words.settings.name))).toBeTruthy();
  });

  it('draws every group, and opens any address, for a company credo has not set', () => {
    at('/settings/languages', doc);

    expect(where()).toBe('/settings/languages');
    expect(screen.getByRole('combobox', { name: words.settings.defaultLanguage })).toBeTruthy();
  });

  it('draws the inventory card only where credo opens it, and sends its address to the landing while closed', async () => {
    const closed = {
      branding: true,
      languages: false,
      staff: false,
      customers: false,
      orders: false,
      deliveries: false,
      reconcile: false,
      products: false,
      prices: true,
      stock: false,
      flow: false,
    };
    const stock = () =>
      screen.queryByRole('link', { name: starting(words.settings.group.stock.name) });
    const first = at('/settings', { ...doc, shown: closed });
    expect(stock()).toBeNull();
    first.unmount();

    const second = at('/settings', { ...doc, shown: { ...closed, stock: true } });
    expect(stock()).toBeTruthy();
    second.unmount();

    at('/settings/stock', { ...doc, shown: closed });
    await waitFor(() => expect(where()).toBe('/settings'));
  });

  it('draws the selling prices’ card only where credo opens it, and sends the addresses of the closed sections to the landing', async () => {
    const closed = {
      branding: true,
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
    };
    const prices = () =>
      screen.queryByRole('link', { name: starting(words.settings.group.prices.name) });
    // Branding alone is open: Settings is that section, so there is no landing to look for the card on
    const first = at('/settings', { ...doc, shown: closed });
    expect(prices()).toBeNull();
    expect(where()).toBe('/settings/branding');
    first.unmount();

    const second = at('/settings', { ...doc, shown: { ...closed, prices: true } });
    expect(where()).toBe('/settings');
    expect(prices()).toBeTruthy();
    second.unmount();

    for (const group of ['prices', 'orders', 'deliveries', 'flow']) {
      const gone = at(`/settings/${group}`, { ...doc, shown: closed });
      await waitFor(() => expect(where()).toBe('/settings/branding'));
      gone.unmount();
    }
  });
});

describe('the settings page by its address', () => {
  const at = (path: string, api: Partial<Api> = {}, onDoc = vi.fn()) =>
    render(
      <Providers colour="#2f7d6d" language="en" test>
        <MemoryRouter initialEntries={[path]}>
          <SettingsPage
            api={api as Api}
            doc={doc}
            onDoc={onDoc}
            onSignedOut={vi.fn()}
            onForbidden={vi.fn()}
          />
          <Where />
        </MemoryRouter>
      </Providers>,
    );
  const where = () => screen.getByTestId('where').textContent;

  it('a group’s address opens that group, and a bare one opens the landing', () => {
    const { unmount } = at('/settings/languages');
    expect(screen.getByRole('combobox', { name: words.settings.defaultLanguage })).toBeTruthy();
    expect(screen.queryByLabelText(starting(words.settings.name))).toBeNull();
    unmount();

    at('/settings/');
    expect(screen.queryByLabelText(starting(words.settings.name))).toBeNull();
    expect(
      screen.getByRole('link', { name: starting(words.settings.group.branding.name) }),
    ).toBeTruthy();
    expect(where()).toBe('/settings/');
  });

  it('a group’s address with a slash at its end opens the group, not the landing', () => {
    at('/settings/branding/');

    expect(screen.getByLabelText(starting(words.settings.name))).toBeTruthy();
  });

  it('an address that names no group goes to the landing', async () => {
    at('/settings/nope');

    await waitFor(() => expect(where()).toBe('/settings'));
    expect(
      screen.getByRole('link', { name: starting(words.settings.group.branding.name) }),
    ).toBeTruthy();
  });

  it('a group’s save sends the stored settings with its change, takes the saved doc, shows the Saved mark by the title and takes it away after a few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const saved = { ...doc, version: 'v2', config: { ...config, name: 'Minh Phátx' } };
    const saveConfig = vi.fn().mockResolvedValue({ kind: 'saved', doc: saved });
    const onDoc = vi.fn();
    at('/settings/branding', { saveConfig }, onDoc);
    await user.type(screen.getByLabelText(starting(words.settings.name)), 'x');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(onDoc).toHaveBeenCalledWith(saved));
    expect(saveConfig).toHaveBeenCalledExactlyOnceWith(saved.config, 'v1');
    expect((await screen.findAllByText(words.settings.savedMark)).length).toBe(1);
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(screen.queryByText(words.settings.savedMark)).toBeNull();
    vi.useRealTimers();
  });

  it('a conflict is told in the group saved, and not in another group', async () => {
    const saveConfig = vi.fn().mockResolvedValue({ kind: 'conflict' });
    at('/settings/branding', { saveConfig });
    await user.type(screen.getByLabelText(starting(words.settings.name)), 'x');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('alert')).textContent).toContain(words.settings.conflict);
    await userEvent.click(screen.getByRole('link', { name: words.settings.title }));
    await userEvent.click(
      screen.getByRole('link', { name: starting(words.settings.group.languages.name) }),
    );

    await waitFor(() => expect(where()).toBe('/settings/languages'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a save keeps another group’s unsaved change, which its card on the landing shows', async () => {
    const saveConfig = vi
      .fn()
      .mockImplementation((sent: TenantConfig) =>
        Promise.resolve({ kind: 'saved', doc: { ...doc, version: 'v2', config: sent } }),
      );
    const api = { saveConfig } as unknown as Api;
    const marked = (group: string) =>
      screen
        .getByRole('link', { name: starting(group) })
        .textContent?.includes(words.settings.unsaved);
    function Held() {
      const [held, setHeld] = useState(doc);
      const navigate = useNavigate();
      return (
        <>
          <SettingsPage
            api={api}
            doc={held}
            onDoc={setHeld}
            onSignedOut={vi.fn()}
            onForbidden={vi.fn()}
          />
          <button onClick={() => void navigate('/settings/languages')}>to languages</button>
          <button onClick={() => void navigate('/settings/branding')}>to branding</button>
          <button onClick={() => void navigate('/settings')}>to landing</button>
        </>
      );
    }
    render(
      <Providers colour="#2f7d6d" language="en" test>
        <MemoryRouter initialEntries={['/settings/branding']}>
          <Held />
        </MemoryRouter>
      </Providers>,
    );
    await user.type(screen.getByLabelText(starting(words.settings.name)), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'to languages' }));
    await userEvent.click(screen.getByRole('checkbox', { name: LANGUAGE_NAMES.en }));
    await userEvent.click(screen.getByRole('button', { name: 'to branding' }));

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await waitFor(() => expect(saveConfig).toHaveBeenCalledOnce());
    await userEvent.click(screen.getByRole('button', { name: 'to landing' }));

    expect(saveConfig).toHaveBeenCalledExactlyOnceWith({ ...config, name: 'Minh Phátx' }, 'v1');
    expect(marked(words.settings.group.languages.name)).toBe(true);
    expect(marked(words.settings.group.branding.name)).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'to languages' }));
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.en }).checked,
    ).toBe(false);
  });

  it('a name the back end trims is saved: the bar, the field’s mark and the card’s mark go', async () => {
    const saveConfig = vi.fn().mockImplementation((sent: TenantConfig) =>
      Promise.resolve({
        kind: 'saved',
        doc: { ...doc, version: 'v2', config: { ...sent, name: sent.name.trim() } },
      }),
    );
    const api = { saveConfig } as unknown as Api;
    function Held() {
      const [held, setHeld] = useState(doc);
      const navigate = useNavigate();
      return (
        <>
          <SettingsPage
            api={api}
            doc={held}
            onDoc={setHeld}
            onSignedOut={vi.fn()}
            onForbidden={vi.fn()}
          />
          <button onClick={() => void navigate('/settings')}>to landing</button>
        </>
      );
    }
    render(
      <Providers colour="#2f7d6d" language="en" test>
        <MemoryRouter initialEntries={['/settings/branding']}>
          <Held />
        </MemoryRouter>
      </Providers>,
    );
    const field = screen.getByLabelText(starting(words.settings.name));
    await userEvent.clear(field);
    await user.type(field, ' Bình An ');
    expect(screen.getByTestId('save-bar')).toBeTruthy();
    expect(screen.getByText(words.settings.edited)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    await waitFor(() => expect(saveConfig).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByTestId('save-bar')).toBeNull());
    expect(screen.queryByText(words.settings.edited)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'to landing' }));
    expect(
      screen
        .getByRole('link', { name: starting(words.settings.group.branding.name) })
        .textContent?.includes(words.settings.unsaved),
    ).toBe(false);
  });
});

describe('what the form holds while the stored settings change under it', () => {
  const newer = { ...doc, version: 'v2', config: { ...config, name: 'Của người khác' } };

  /** The page over a document the test's app holds, with buttons to move between the groups. */
  const held = (api: Partial<Api>, first: ConfigDoc = doc) => {
    function Held() {
      const [stored, setStored] = useState(first);
      const navigate = useNavigate();
      return (
        <>
          <SettingsPage
            api={api as Api}
            doc={stored}
            onDoc={setStored}
            onSignedOut={vi.fn()}
            onForbidden={vi.fn()}
          />
          <button onClick={() => void navigate('/settings/languages')}>to languages</button>
          <button onClick={() => void navigate('/settings/branding')}>to branding</button>
          <button onClick={() => void navigate('/settings')}>to landing</button>
        </>
      );
    }
    return render(
      <Providers colour="#2f7d6d" language="en" test>
        <MemoryRouter initialEntries={['/settings/branding']}>
          <Held />
        </MemoryRouter>
      </Providers>,
    );
  };
  const go = (where: string) => userEvent.click(screen.getByRole('button', { name: where }));
  const name = () => screen.getByLabelText<HTMLInputElement>(starting(words.settings.name));
  const english = () => screen.getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.en });

  it('a reload after a conflict shows the newer settings in the group and keeps another group’s change', async () => {
    const api = {
      saveConfig: vi.fn().mockResolvedValue({ kind: 'conflict' }),
      getConfig: vi.fn().mockResolvedValue(newer),
    };
    held(api);
    await go('to languages');
    await userEvent.click(english());
    await go('to branding');
    await user.type(name(), 'x');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    await userEvent.click(
      await screen.findByRole('button', { name: words.settings.conflictReload }),
    );

    await waitFor(() => expect(name().value).toBe('Của người khác'));
    expect(screen.queryByTestId('save-bar')).toBeNull();
    await go('to languages');
    expect(english().checked).toBe(false);
    expect(screen.getByTestId('save-bar')).toBeTruthy();
  });

  it('a reload that fails says so and can be tried again, the drafts still held', async () => {
    const api = {
      saveConfig: vi.fn().mockResolvedValue({ kind: 'conflict' }),
      getConfig: vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(newer),
    };
    held(api);
    await user.type(name(), 'x');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await userEvent.click(
      await screen.findByRole('button', { name: words.settings.conflictReload }),
    );

    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));

    await waitFor(() => expect(name().value).toBe('Của người khác'));
  });

  it('a picture’s save that brings another session’s newer settings shows none of them as this person’s change', async () => {
    const savePicture = vi.fn().mockResolvedValue({ kind: 'saved', doc: newer });
    held({ savePicture });
    await user.type(screen.getByLabelText(starting(words.settings.description)), 'mô tả');

    await userEvent.upload(
      document.querySelectorAll<HTMLInputElement>('input[type=file]')[0],
      new File(['x'], 'logo.png', { type: 'image/png' }),
    );

    await waitFor(() => expect(name().value).toBe('Của người khác'));
    const bar = screen.getByTestId('save-bar').textContent;
    expect(bar).toContain(words.settings.dirty.replace('{{count}}', '1'));
    expect(bar).not.toContain(words.settings.description);
  });

  it('A picture saved after a conflict keeps the typed text and the notice, and the reload after it still takes the newer settings', async () => {
    const savePicture = vi.fn().mockResolvedValue({ kind: 'saved', doc: newer });
    held({
      savePicture,
      saveConfig: vi.fn().mockResolvedValue({ kind: 'conflict' }),
      getConfig: vi.fn(() => Promise.resolve(structuredClone(newer))),
    });
    await user.type(name(), 'x');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByRole('button', { name: words.settings.conflictReload });

    await userEvent.upload(
      document.querySelectorAll<HTMLInputElement>('input[type=file]')[0],
      new File(['x'], 'logo.png', { type: 'image/png' }),
    );

    await waitFor(() => expect(savePicture).toHaveBeenCalled());
    expect(name().value).toBe('Minh Phátx');
    expect(screen.getByRole('button', { name: words.settings.conflictReload })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.settings.conflictReload }));
    await waitFor(() => expect(name().value).toBe('Của người khác'));
  });

  it('a failed save’s message goes when the person leaves the group, and is not there on coming back', async () => {
    held({ saveConfig: vi.fn().mockRejectedValue(new ApiError(503)) });
    await user.type(name(), 'x');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('alert')).textContent).toContain(words.settings.saveFailed);

    await go('to landing');
    await go('to branding');

    expect(screen.queryByRole('alert')).toBeNull();
    expect(name().value).toBe('Minh Phátx');
  });

  it('a refused save says so, and its message too goes with the visit', async () => {
    held({ saveConfig: vi.fn().mockRejectedValue(new ApiError(400)) });
    await user.type(name(), 'x');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('alert')).textContent).toContain(words.settings.saveRefused);

    await go('to languages');

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('one group’s save under way does not make another group’s Save busy', async () => {
    let finish: (value: unknown) => void = () => {};
    const saveConfig = vi.fn().mockReturnValue(new Promise((resolve) => (finish = resolve)));
    held({ saveConfig });
    await go('to languages');
    await userEvent.click(english());
    await go('to branding');
    await user.type(name(), 'x');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await waitFor(() => expect(saveConfig).toHaveBeenCalledOnce());
    expect(
      screen.getByRole('button', { name: words.settings.save }).hasAttribute('data-loading'),
    ).toBe(true);

    await go('to languages');

    expect(
      screen.getByRole('button', { name: words.settings.save }).hasAttribute('data-loading'),
    ).toBe(false);
    await act(() => Promise.resolve(finish({ kind: 'conflict' })));
  });
});

describe('the settings page with one section open for the person', () => {
  const ONLY_BRANDING = {
    branding: true,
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
  };
  const at = (path: string, held: ConfigDoc, framed = false) => {
    const page = (
      <SettingsPage
        api={{} as Api}
        doc={held}
        onDoc={vi.fn()}
        onSignedOut={vi.fn()}
        onForbidden={vi.fn()}
      />
    );
    return render(
      <Providers colour="#2f7d6d" language="en" test>
        <MemoryRouter initialEntries={[path]}>
          {framed ? (
            <FrameContext
              value={{
                pages: PAGES,
                links: [],
                languages: ['en'],
                onLanguage: vi.fn(),
                onSignOut: vi.fn(),
                morePath: '/more',
                pathname: path,
              }}
            >
              {page}
            </FrameContext>
          ) : (
            page
          )}
          <Where />
        </MemoryRouter>
      </Providers>,
    );
  };
  const where = () => screen.getByTestId('where').textContent;
  const shown = { ...doc, shown: ONLY_BRANDING };

  it('opens that section at once, with no landing, and an address of a section not open leads to it', async () => {
    const landing = at('/settings', shown);
    expect(where()).toBe('/settings/branding');
    expect(screen.getByLabelText(starting(words.settings.name))).toBeTruthy();
    landing.unmount();

    at('/settings/languages', shown);
    await waitFor(() => expect(where()).toBe('/settings/branding'));
  });

  it('draws no way back to Settings from 768, where the side menu’s lit Settings is the page', () => {
    atWidth('wide');
    at('/settings/branding', shown);

    expect(screen.queryByRole('link', { name: words.settings.title })).toBeNull();
    expect(
      screen.getByRole('heading', { level: 2, name: words.settings.group.branding.name }),
    ).toBeTruthy();
  });

  it('draws More as the way back on a phone in the frame, and none outside it', () => {
    atWidth('phone');
    const framed = at('/settings/branding', shown, true);
    expect(screen.getByRole('link', { name: words.nav.more }).getAttribute('href')).toBe('/more');
    framed.unmount();

    at('/settings/branding', shown);
    expect(screen.queryByRole('link', { name: words.nav.more })).toBeNull();
    expect(screen.queryByRole('link', { name: words.settings.title })).toBeNull();
  });

  it('a section not allowed to the person says so with no way back to a landing there is none of', () => {
    atWidth('wide');
    at('/settings/staff', { ...doc, shown: { ...ONLY_BRANDING, staff: true } });

    expect(screen.getByRole('heading', { name: words.forbidden.title })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.settings.title })).toBeNull();
  });

  it('keeps the way back to Settings where more than one section is open', () => {
    atWidth('wide');
    at('/settings/branding', { ...doc, shown: { ...ONLY_BRANDING, prices: true } });

    expect(screen.getByRole('link', { name: words.settings.title }).getAttribute('href')).toBe(
      '/settings',
    );
  });
});
