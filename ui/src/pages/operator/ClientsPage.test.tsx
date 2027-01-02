import { phoneShown } from '@credo/shared';
import { DEMO_CLIENTS } from '@credo/shared/demo';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { ClientsPage } from './ClientsPage';

import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const list = (clients: Awaited<ReturnType<Api['listClients']>>) => ({
  listClients: vi.fn(() => Promise.resolve(clients)),
  listSignUps: vi.fn(() => Promise.resolve([])),
});
const item = (code: string, name: string, madeAt: number | null) => ({
  code,
  name,
  madeAt,
  link: `/login?client-code=${code}`,
});
/** Where the router stands, for a press that opens a page. */
function Where() {
  return <p data-testid="at">{useLocation().pathname}</p>;
}
const SOME = [
  item('binh-an', 'Bình An', Date.UTC(2026, 9, 21, 12)),
  item('old-one', 'Old One', null),
];

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('ClientsPage', () => {
  it('lists each client’s name with its code, the box and the made-on day, newest as the BFF answers, with a dash for none', async () => {
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);

    const rows = await screen.findAllByRole('row');
    expect(
      rows.map((row) =>
        within(row)
          .queryAllByRole('cell')
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      [],
      ['Bình Anbinh-an', 'home', '21 Oct 2026', ''],
      ['Old Oneold-one', 'home', '—', ''],
    ]);
    expect(
      screen.getByRole('columnheader', { name: new RegExp(`^${words.operator.colName}`) }),
    ).toBeTruthy();
    expect(
      screen.getByRole('columnheader', { name: new RegExp(`^${words.operator.colBox}`) }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: words.operator.add }).getAttribute('href')).toBe(
      '/operator/clients/new',
    );
    // the name is a press that opens the company's page; the one act left in view is the link; the rest are in the menu
    for (const [row, name] of [
      [rows[1], 'Bình An'],
      [rows[2], 'Old One'],
    ] as const) {
      expect(
        within(row)
          .getAllByRole('button')
          .map((one) => one.getAttribute('aria-label') ?? one.textContent),
      ).toEqual([name, words.operator.copyLink, words.person.moreActs]);
    }
    // with no company waiting, the list has no heading of its own
    expect(screen.queryByRole('heading', { name: words.operator.activeTitle })).toBeNull();
  });

  const menuOf = async (code: string) => {
    const row = screen.getByRole('row', { name: new RegExp(code) });
    await userEvent.click(within(row).getByRole('button', { name: words.person.moreActs }));
    return within(row).getAllByRole('menuitem');
  };

  it('opens the company’s page from the row’s menu, and its name opens the quick view whose foot opens the page, the delete last', async () => {
    draw(
      <>
        <ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />
        <Where />
      </>,
    );
    await screen.findAllByRole('row');
    const at = () => screen.getByTestId('at').textContent;

    const items = await menuOf('binh-an');

    expect(items.map((one) => one.textContent)).toEqual([
      words.operator.companySettings,
      words.operator.deleteClient,
    ]);
    await userEvent.click(items[0]);
    expect(at()).toBe('/operator/clients/binh-an');
    await userEvent.click((await menuOf('binh-an'))[1]);
    expect(at()).toBe('/operator/clients/binh-an/delete');
    await userEvent.click(
      within(screen.getByRole('row', { name: /old-one/ })).getByRole('button', {
        name: 'Old One',
      }),
    );
    expect(at()).toBe('/operator/clients/binh-an/delete');
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Old One' })).getByRole('button', {
        name: words.operator.companySettings,
      }),
    );
    expect(at()).toBe('/operator/clients/old-one');
  });

  it('shows the day in the language shown', async () => {
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />, 'vi');

    expect(await screen.findByText('21/10/2026')).toBeTruthy();
    expect(
      screen.getByRole('columnheader', { name: new RegExp(`^${wordsVi.operator.colMade}`) }),
    ).toBeTruthy();
  });

  let user = userEvent.setup();
  const copyOf = async (name: string) =>
    user.click(
      within(screen.getByRole('row', { name: new RegExp(name) })).getByRole('button', {
        name: words.operator.copyLink,
      }),
    );

  it('copies a client’s sign-in link, this address and the link path, and says whose link it copied', async () => {
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
    user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');
    await screen.findAllByRole('row');

    await copyOf('binh-an');

    expect(copied).toHaveBeenCalledExactlyOnceWith(
      `${window.location.origin}/login?client-code=binh-an`,
    );
    expect((await screen.findByRole('status')).textContent).toBe(
      words.operator.linkCopied.replace('{{name}}', 'Bình An'),
    );
  });

  it('says so when the link cannot be copied', async () => {
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
    user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await screen.findAllByRole('row');

    await copyOf('binh-an');

    expect((await screen.findByRole('alert')).textContent).toBe(
      `${words.operator.copyRefused}${window.location.origin}/login?client-code=binh-an`,
    );
  });

  it('From the operator’s address a client’s copied link is the company’s own address', async () => {
    vi.stubGlobal('location', new URL('https://operator.ridge.example.test/operator'));
    try {
      draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
      user = userEvent.setup();
      const copied = vi.spyOn(navigator.clipboard, 'writeText');
      await screen.findAllByRole('row');

      await copyOf('binh-an');

      expect(copied).toHaveBeenCalledExactlyOnceWith('https://binh-an.ridge.example.test/login');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('copies the link a company signs itself up at, its own address elsewhere and www from the operator’s, and says so or shows it where the clipboard refused', async () => {
    const press = async () => {
      draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
      user = userEvent.setup();
      const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      await screen.findAllByRole('row');
      await user.click(screen.getByRole('button', { name: words.operator.copySignUpLink }));
      return writeText;
    };
    expect(await press()).toHaveBeenLastCalledWith(`${window.location.origin}/sign-up`);
    expect((await screen.findByRole('status')).textContent).toBe(words.operator.signUpCopied);
    cleanup();

    vi.stubGlobal('location', new URL('https://operator.ridge.example.test/operator/clients'));
    try {
      const writeText = await press();
      expect(writeText).toHaveBeenLastCalledWith('https://www.ridge.example.test/sign-up');
      writeText.mockRejectedValue(new Error('denied'));
      await user.click(screen.getByRole('button', { name: words.operator.copySignUpLink }));
      expect((await screen.findByRole('alert')).textContent).toBe(
        `${words.operator.copyRefused}https://www.ridge.example.test/sign-up`,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('on a phone the title row holds the title and a “+” at its end with its short word; from 768 the button stays', async () => {
    atWidth('phone');
    const { unmount } = draw(
      <ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />,
    );
    expect(await screen.findByRole('button', { name: 'Bình An' })).toBeTruthy();
    const add = screen.getByRole('link', { name: words.operator.add });
    expect(add.getAttribute('href')).toBe('/operator/clients/new');
    expect(add.textContent).toBe(words.common.addShort);
    unmount();

    atWidth('rows');
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
    expect((await screen.findByRole('link', { name: words.operator.add })).textContent).toBe(
      words.operator.add,
    );
  });

  it('on a tablet each client is a row, its link and menu in view and no table', async () => {
    atWidth('rows');
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
    expect(await screen.findAllByTestId('record')).toHaveLength(2);
    expect(screen.queryByRole('table')).toBeNull();
    const first = within(screen.getAllByTestId('record')[0]);
    expect(first.getByText('Bình An')).toBeTruthy();
    expect(first.getByRole('button', { name: words.operator.copyLink })).toBeTruthy();
    expect(first.getByRole('button', { name: words.person.moreActs })).toBeTruthy();
  });

  it('on a phone each client is a plain row that opens the company’s page, its link behind a left swipe, no menu and no table', async () => {
    atWidth('phone');
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);

    expect(await screen.findByRole('button', { name: 'Bình An' })).toBeTruthy();
    expect(screen.queryAllByTestId('record')).toHaveLength(0);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('button', { name: words.operator.copyLink })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();

    const copied = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    fireEvent.click(screen.getAllByRole('button', { name: words.operator.copyLink })[0]);
    await waitFor(() => expect(copied).toHaveBeenCalledOnce());
  });

  it('on a phone a press on a company opens its page at once, with no panel', async () => {
    atWidth('phone');
    draw(
      <>
        <ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />
        <Where />
      </>,
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Bình An' }));

    expect(screen.getByTestId('at').textContent).toBe('/operator/clients/binh-an');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  const sheetOf = async (name: string) => within(await screen.findByRole('dialog', { name }));

  it('from 768 a press on the name opens the company’s panel with what the list holds and no call of its own: its address, its server and its day', async () => {
    const clients = list([
      { ...item('binh-an', 'Bình An', Date.UTC(2026, 9, 21, 12)), box: 'b2' },
      { ...item('old-one', 'Old One', null), move: { form: 'copying' as const, box: 'b3' } },
    ]);
    draw(<ClientsPage api={clients as unknown as Api} onSignedOut={vi.fn()} />);
    await screen.findAllByRole('row');

    await userEvent.click(screen.getByRole('button', { name: 'Bình An' }));

    const sheet = await sheetOf('Bình An');
    expect(sheet.getByText('binh-an')).toBeTruthy();
    expect(sheet.getByText(`${window.location.origin}/login?client-code=binh-an`)).toBeTruthy();
    expect(sheet.getByText('b2')).toBeTruthy();
    expect(sheet.getByText('21 Oct 2026')).toBeTruthy();
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([words.operator.sectionSignIn, words.operator.sectionStorage]);
    expect(clients.listClients).toHaveBeenCalledTimes(1);
    // The list stays drawn behind it.
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Old One' }));
    expect(
      (await sheetOf('Old One')).getByText(
        words.operator.boxCopying.replace('{{box}}', 'home').replace('{{to}}', 'b3'),
      ),
    ).toBeTruthy();
  });

  it('“Sao chép đường dẫn” in the panel closes it, and the page says whose link it copied, or that the clipboard refused', async () => {
    draw(<ClientsPage api={list(SOME) as unknown as Api} onSignedOut={vi.fn()} />);
    user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await screen.findAllByRole('row');

    await user.click(screen.getByRole('button', { name: 'Bình An' }));
    await user.click(
      (await sheetOf('Bình An')).getByRole('button', { name: words.operator.copyLink }),
    );

    expect(copied).toHaveBeenCalledExactlyOnceWith(
      `${window.location.origin}/login?client-code=binh-an`,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('status')).textContent).toBe(
      words.operator.linkCopied.replace('{{name}}', 'Bình An'),
    );

    copied.mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Old One' }));
    await user.click(
      (await sheetOf('Old One')).getByRole('button', { name: words.operator.copyLink }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toBe(
      `${words.operator.copyRefused}${window.location.origin}/login?client-code=old-one`,
    );
  });

  it('With no client yet, the list says so and still offers to add the first', async () => {
    draw(<ClientsPage api={list([]) as unknown as Api} onSignedOut={vi.fn()} />);

    expect(await screen.findByText(words.operator.empty)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('link', { name: words.operator.add })).toBeTruthy();
  });

  it('A list that cannot be loaded says so and offers to try again, which reads it again', async () => {
    const listClients = vi
      .fn<Api['listClients']>()
      .mockRejectedValueOnce(new ApiError(503))
      .mockResolvedValue([item(DEMO_CLIENTS[0].code, 'Minh Phát', 1)]);
    const onSignedOut = vi.fn();
    draw(
      <ClientsPage
        api={{ listClients, listSignUps: () => Promise.resolve([]) } as unknown as Api}
        onSignedOut={onSignedOut}
      />,
    );

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.loadFailed);
    expect(screen.getByRole('link', { name: words.operator.add })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));

    expect(await screen.findByText('Minh Phát')).toBeTruthy();
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('A 401 on the list signs the operator out', async () => {
    const onSignedOut = vi.fn();
    const api = {
      listClients: () => Promise.reject(new ApiError(401)),
      listSignUps: () => Promise.resolve([]),
    } as unknown as Api;
    draw(<ClientsPage api={api} onSignedOut={onSignedOut} />);

    await screen.findByRole('alert');
    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});

describe('the waiting companies above the list', () => {
  afterEach(() => vi.useRealTimers());

  const sentAt = Date.UTC(2026, 10, 3, 12);
  /** The first password the approval answers. */
  const MADE = 'k7@Qm4xT!p2W';
  const waiting = {
    code: 'son-ha',
    name: 'Sơn Hà Vật Liệu',
    contactName: 'Lê Minh Châu',
    contactPhone: '0903 555 012',
    sentAt,
  };
  const apiOf = (extra: Partial<Record<keyof Api, unknown>> = {}) => {
    const api = {
      listClients: vi.fn(() => Promise.resolve(SOME)),
      listSignUps: vi.fn(() => Promise.resolve([waiting])),
      approveSignUp: vi.fn(() =>
        Promise.resolve({ kind: 'approved' as const, link: '/login', password: MADE }),
      ),
      refuseSignUp: vi.fn(() => Promise.resolve()),
      ...extra,
    };
    draw(<ClientsPage api={api as unknown as Api} onSignedOut={vi.fn()} />);
    return api;
  };
  const waitingRow = () => screen.getByRole('row', { name: new RegExp(waiting.code) });
  const ask = () =>
    userEvent.click(within(waitingRow()).getByRole('button', { name: words.operator.approve }));
  const confirmApproval = () =>
    userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.operator.approve }),
    );
  /** The row's press, then the window's. */
  const approve = async () => {
    await ask();
    await confirmApproval();
  };
  /** The row's one other act is its own press, not a menu of one. */
  const refuse = () =>
    userEvent.click(within(waitingRow()).getByRole('button', { name: words.operator.refuse }));

  it('lists each waiting company’s name, address, contact and day asked, Approve its main act, above the companies, each list under its heading', async () => {
    apiOf();

    const heading = await screen.findByRole('heading', {
      level: 3,
      name: words.operator.waitingTitle,
    });
    const active = screen.getByRole('heading', { level: 3, name: words.operator.activeTitle });
    expect(
      within(waitingRow())
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual([
      `${waiting.name}${waiting.code}`,
      `${waiting.contactName}${phoneShown(waiting.contactPhone)}`,
      '3 Nov 2026',
      '',
    ]);
    expect(
      within(waitingRow())
        .getByRole('button', { name: words.operator.approve })
        .getAttribute('data-variant'),
    ).toBe('filled');
    // above the companies: the waiting block's heading, the companies' heading, then the first company
    const firstCompany = screen.getByRole('row', { name: /binh-an/ });
    expect(heading.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      active.compareDocumentPosition(firstCompany) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('on a tablet’s row, says the address, the owner’s name, the number and the day asked', async () => {
    atWidth('rows');
    apiOf();

    await screen.findByRole('heading', { level: 3, name: words.operator.waitingTitle });

    expect(
      screen.getByText(
        `${waiting.code} · ${waiting.contactName} · 0903-\u2060555-\u2060012 · 3 Nov 2026`,
      ),
    ).toBeTruthy();
  });

  it('on a phone the approval and the refusal are asked in a bottom sheet sized to what they hold, not a full screen', async () => {
    atWidth('phone');
    apiOf();
    await screen.findByText(waiting.name);

    await userEvent.click(screen.getByRole('button', { name: waiting.name }));
    await userEvent.click(await screen.findByRole('button', { name: words.operator.approve }));
    const approving = await screen.findByRole('dialog');
    expect(approving.closest('.mantine-Drawer-content')).not.toBeNull();
    await userEvent.click(
      within(approving).getByRole('button', { name: words.operator.approveCancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await userEvent.click(screen.getByRole('button', { name: waiting.name }));
    await userEvent.click(await screen.findByRole('button', { name: words.operator.refuse }));
    expect((await screen.findByRole('dialog')).closest('.mantine-Drawer-content')).not.toBeNull();
  });

  it('shows no block where none waits, and none where the list cannot be read', async () => {
    apiOf({ listSignUps: vi.fn(() => Promise.resolve([])) });
    await screen.findByRole('table');
    expect(screen.queryByRole('heading', { name: words.operator.waitingTitle })).toBeNull();
    expect(screen.queryByRole('heading', { name: words.operator.activeTitle })).toBeNull();
  });

  it('shows no block while the companies’ list is not read, so a failed page says the one thing', async () => {
    apiOf({ listClients: vi.fn(() => Promise.reject(new ApiError(503, true))) });

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.operator.waitingTitle })).toBeNull();
    expect(screen.queryByText(waiting.name)).toBeNull();
  });

  it('shows no block where the list cannot be read, and the companies still show', async () => {
    apiOf({ listSignUps: vi.fn(() => Promise.reject(new ApiError(null))) });

    expect(await screen.findByText('Bình An')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.operator.waitingTitle })).toBeNull();
  });

  it('a waiting list that fails to load says so, with a press to try again that reads it again, and the companies still show', async () => {
    const listSignUps = vi
      .fn<Api['listSignUps']>()
      .mockRejectedValueOnce(new ApiError(503, true))
      .mockResolvedValue([waiting]);
    apiOf({ listSignUps });

    expect(await screen.findByText(words.operator.waitingFailed)).toBeTruthy();
    expect(screen.getByText('Bình An')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.operator.waitingTitle })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));

    expect(await screen.findByRole('heading', { name: words.operator.waitingTitle })).toBeTruthy();
    expect(screen.queryByText(words.operator.waitingFailed)).toBeNull();
    expect(listSignUps).toHaveBeenCalledTimes(2);
  });

  it('the waiting list is read again each time the operator comes back to the window, and not while it is away', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const listSignUps = vi.fn<Api['listSignUps']>(() => Promise.resolve([waiting]));
    apiOf({ listSignUps });
    await screen.findByRole('heading', { name: words.operator.waitingTitle });
    expect(listSignUps).toHaveBeenCalledTimes(1);

    act(() => focusManager.setFocused(false));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(listSignUps).toHaveBeenCalledTimes(1);

    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(listSignUps).toHaveBeenCalledTimes(2));
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(listSignUps).toHaveBeenCalledTimes(3));
    // never on a timer: no read arrives while the window stays in view
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(listSignUps).toHaveBeenCalledTimes(3);
  });

  it('signs the person out where the waiting sign-ups are read after a session that ended', async () => {
    const onSignedOut = vi.fn();
    const api = {
      listClients: vi.fn(() => Promise.resolve(SOME)),
      listSignUps: vi.fn(() => Promise.reject(new ApiError(401))),
    };
    draw(<ClientsPage api={api as unknown as Api} onSignedOut={onSignedOut} />);

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
  });

  /** The message of an approval, as the window's one box holds it. */
  const messageIn = (sheet: HTMLElement) =>
    within(sheet).getByRole<HTMLTextAreaElement>('textbox', { name: words.invite.message }).value;
  const lines = (...extra: string[]) =>
    [
      words.operator.messageHello
        .replace('{{name}}', waiting.contactName)
        .replace('{{company}}', waiting.name),
      words.operator.messageLink.replace(
        '{{link}}',
        `${window.location.origin}/login?client-code=son-ha`,
      ),
      words.operator.messagePhone.replace('{{phone}}', '0903-555-012'),
      ...extra,
    ].join('\n');

  it('approves a company: opens the window of the one message to send her (the link, her phone and the password), and “Done” after a copy closes it, leaving the waiting rows without it and the companies read again', async () => {
    const api = apiOf();
    await screen.findByText(waiting.name);
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();

    await approve();

    const sheet = await screen.findByRole('dialog');
    expect(
      within(sheet).getByText(words.operator.approvedTitle.replace('{{name}}', waiting.name)),
    ).toBeTruthy();
    expect(within(sheet).getByText(waiting.code)).toBeTruthy();
    expect(
      within(sheet).getByText(
        words.operator.approvedIntro.replace('{{contactName}}', waiting.contactName),
      ),
    ).toBeTruthy();
    const message = lines(words.operator.messagePassword.replace('{{password}}', MADE));
    expect(messageIn(sheet)).toBe(message);
    fireEvent.click(within(sheet).getByRole('button', { name: words.invite.copy }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(message);
    await within(sheet).findByRole('button', { name: words.operator.copied });
    await userEvent.click(within(sheet).getByRole('button', { name: words.parts.done }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Closed, the password is gone from the page.
    expect(document.body.innerHTML).not.toContain(MADE);
    expect(api.approveSignUp).toHaveBeenCalledExactlyOnceWith('son-ha');
    expect(screen.queryByRole('button', { name: words.operator.approve })).toBeNull();
    expect(api.listClients).toHaveBeenCalledTimes(2);
  });

  it('from an older BFF, which made no password, the message holds the link and the phone and no password line, and “Done” closes at once', async () => {
    apiOf({
      approveSignUp: vi.fn(() =>
        Promise.resolve({ kind: 'approved' as const, link: '/login', password: null }),
      ),
    });
    await screen.findByText(waiting.name);

    await approve();

    const sheet = await screen.findByRole('dialog');
    expect(messageIn(sheet)).toBe(lines());
    await userEvent.click(within(sheet).getByRole('button', { name: words.parts.done }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('asks before an approval in a window: the company, its code, its owner and what opens; the row’s press sends nothing and Not now keeps the request', async () => {
    const api = apiOf();
    await screen.findByText(waiting.name);

    await ask();

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(words.operator.approveTitle.replace('{{name}}', waiting.name)),
    ).toBeTruthy();
    expect(within(dialog).getByText(waiting.code)).toBeTruthy();
    expect(
      within(dialog).getByText(`${waiting.contactName} · ${phoneShown(waiting.contactPhone)}`),
    ).toBeTruthy();
    expect(within(dialog).getByText(words.operator.approveAsk)).toBeTruthy();
    expect(
      within(dialog)
        .getByRole('button', { name: words.operator.approve })
        .getAttribute('data-variant'),
    ).toBe('filled');
    expect(api.approveSignUp).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole('button', { name: words.operator.approveCancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.approveSignUp).not.toHaveBeenCalled();
    expect(screen.getByText(waiting.name)).toBeTruthy();

    await ask();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.parts.close }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.approveSignUp).not.toHaveBeenCalled();
  });

  it('two presses on the window’s Approve send one approval, which is busy until the answer and closes the window', async () => {
    let answer: (value: { kind: 'approved'; link: string; password: string }) => void = () =>
      undefined;
    const api = apiOf({
      approveSignUp: vi.fn(
        () =>
          new Promise((done) => {
            answer = done;
          }),
      ),
    });
    await screen.findByText(waiting.name);
    await ask();

    await confirmApproval();
    await confirmApproval();
    // the Enter key submits the window's form without the button: no second approval either
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);

    expect(api.approveSignUp).toHaveBeenCalledExactlyOnceWith('son-ha');
    expect(screen.getByRole('dialog')).toBeTruthy();
    act(() => answer({ kind: 'approved', link: '/login', password: MADE }));
    // The window gives way to the sheet of what to send her.
    expect(
      await screen.findByText(words.operator.approvedTitle.replace('{{name}}', waiting.name)),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.operator.approve })).toBeNull();
    expect(api.approveSignUp).toHaveBeenCalledTimes(1);
  });

  it('a list read again or moved while the window is open changes neither the company asked about nor what is sent', async () => {
    const other = { ...waiting, code: 'an-phat', name: 'An Phát' };
    let rows = [waiting, other];
    const api = apiOf({ listSignUps: vi.fn(() => Promise.resolve(rows)) });
    await screen.findByText(waiting.name);
    await ask();

    rows = [other, waiting];
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(api.listSignUps).toHaveBeenCalledTimes(2));
    await screen.findByRole('dialog');
    await confirmApproval();

    await waitFor(() => expect(api.approveSignUp).toHaveBeenCalledExactlyOnceWith('son-ha'));
  });

  it('closes the window of a company that is no longer waiting, and sends nothing', async () => {
    let rows = [waiting];
    const api = apiOf({ listSignUps: vi.fn(() => Promise.resolve(rows)) });
    await screen.findByText(waiting.name);
    await ask();

    rows = [];
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.approveSignUp).not.toHaveBeenCalled();
  });

  it.each([
    ['no answer', new ApiError(null), words.operator.approveUnsure],
    ['a throw that is no answer', new Error('lost'), words.operator.approveUnsure],
    ['the server’s own failure', new ApiError(503), words.operator.approveUnsure],
    ['a request no longer there', new ApiError(404), words.operator.approveGone],
  ])(
    'after %s, says what it can know of the approval and reads both lists again',
    async (_name, refusal, said) => {
      const api = apiOf({ approveSignUp: vi.fn(() => Promise.reject(refusal)) });
      await screen.findByText(waiting.name);

      await approve();

      expect(await screen.findByText(said.replace('{{name}}', waiting.name))).toBeTruthy();
      await waitFor(() => expect(api.listSignUps).toHaveBeenCalledTimes(2));
      expect(api.listClients).toHaveBeenCalledTimes(2);
    },
  );

  it('keeps the request where the address was made meanwhile or the call fails, and says so', async () => {
    const api = apiOf({
      approveSignUp: vi
        .fn()
        .mockResolvedValueOnce({ kind: 'taken' })
        .mockRejectedValueOnce(new ApiError(400)),
    });
    await screen.findByText(waiting.name);

    await approve();
    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.taken);
    await approve();
    await screen.findByText(words.operator.approveFailed.replace('{{name}}', waiting.name));

    expect(api.approveSignUp).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: words.operator.approve })).toBeTruthy();
  });

  it('asks before a refusal in a dialog: Keep it waiting keeps the request and sends nothing, the red confirm removes it', async () => {
    const api = apiOf();
    await screen.findByText(waiting.name);

    await refuse();
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(words.operator.refuseTitle.replace('{{name}}', waiting.name)),
    ).toBeTruthy();
    expect(within(dialog).getByText(words.operator.refuseAsk)).toBeTruthy();
    expect(
      within(dialog)
        .getByRole('button', { name: words.operator.refuseConfirm })
        .getAttribute('data-variant'),
    ).toBe('filled');
    expect(api.refuseSignUp).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole('button', { name: words.operator.refuseCancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.refuseSignUp).not.toHaveBeenCalled();

    await refuse();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.operator.refuseConfirm,
      }),
    );

    await waitFor(() => expect(screen.queryByText(waiting.name)).toBeNull());
    expect(api.refuseSignUp).toHaveBeenCalledExactlyOnceWith('son-ha');
  });

  it('the dialog’s close button, like Keep it waiting, sends nothing', async () => {
    const api = apiOf();
    await screen.findByText(waiting.name);

    await refuse();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: words.parts.close }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.refuseSignUp).not.toHaveBeenCalled();
  });

  it('says a refusal that failed, and keeps the request', async () => {
    apiOf({ refuseSignUp: vi.fn(() => Promise.reject(new ApiError(503))) });
    await screen.findByText(waiting.name);

    await refuse();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: words.operator.refuseConfirm,
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);
    expect(screen.getByText(waiting.name)).toBeTruthy();
  });

  it('a signed-out operator is sent to sign in when a waiting call is refused with a 401', async () => {
    const onSignedOut = vi.fn();
    const api = {
      listClients: vi.fn(() => Promise.resolve(SOME)),
      listSignUps: vi.fn(() => Promise.resolve([waiting])),
      approveSignUp: vi.fn(() => Promise.reject(new ApiError(401, true))),
      refuseSignUp: vi.fn(),
    };
    draw(<ClientsPage api={api as unknown as Api} onSignedOut={onSignedOut} />);
    await screen.findByText(waiting.name);

    await approve();

    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
  });
});
