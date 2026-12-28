import { PAGE_BEHIND } from '@credo/shared';
import { DEMO_PRODUCTS, DEMO_SERVICES } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../tests/open';
import { atWidth } from '../tests/width';
import { ApiError } from './api';
import { CHECK_EVERY_MS } from './copies';
import { DICTIONARIES } from './i18n';

const words = DICTIONARIES.vi;
const product = DEMO_PRODUCTS[0];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The customers' list open, the back end answering each minute with the build given. */
async function openOn(build: string, another: boolean) {
  atWidth('wide');
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const pageIsOld = vi.fn(() => Promise.resolve(another));
  const drawn = openApp('/customers', {
    language: 'vi',
    pageIsOld,
    override: (spied, original) => {
      spied.checkCopies.mockImplementation(async (held) => ({
        ...(await original.checkCopies(held)),
        build,
      }));
    },
  });
  await screen.findByRole('heading', { level: 1 });
  const minute = () => act(() => vi.advanceTimersByTimeAsync(CHECK_EVERY_MS + 10));
  return { ...drawn, pageIsOld, minute };
}

describe('a page that is older than the site', () => {
  it('offers the reload, with one button, when the back end’s build is another and the site serves another page', async () => {
    const { minute, pageIsOld } = await openOn('another-build', true);
    expect(screen.queryByText(words.newVersion.offer)).toBeNull();

    await minute();

    expect(await screen.findByText(words.newVersion.offer)).toBeTruthy();
    expect(pageIsOld).toHaveBeenCalled();
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    await userEvent.click(screen.getByRole('button', { name: words.crash.reload }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('offers nothing when the back end is ahead but the site serves this very page', async () => {
    const { minute, pageIsOld } = await openOn('another-build', false);

    await minute();

    await waitFor(() => expect(pageIsOld).toHaveBeenCalled());
    expect(screen.queryByText(words.newVersion.offer)).toBeNull();
  });

  it('offers nothing, and asks the site nothing, when the back end’s build is the page’s own', async () => {
    const { minute, pageIsOld } = await openOn(DEMO_SERVICES.build, true);
    await minute();

    expect(pageIsOld).not.toHaveBeenCalled();
    expect(screen.queryByText(words.newVersion.offer)).toBeNull();
  });

  it('hides the offer while a form is open and shows it again once it is closed', async () => {
    const { minute } = await openOn('another-build', true);
    await minute();
    await screen.findByText(words.newVersion.offer);

    const form = document.createElement('form');
    document.body.append(form);
    await waitFor(() => expect(screen.queryByText(words.newVersion.offer)).toBeNull());

    form.remove();
    expect(await screen.findByText(words.newVersion.offer)).toBeTruthy();
  });
});

describe('a save from a page that is behind', () => {
  it('says the page is an old version over the page, and what was typed is still in its box', async () => {
    atWidth('wide');
    const user = userEvent.setup({ delay: null });
    openApp(`/products/${product.id}`, {
      language: 'vi',
      override: (spied) => {
        spied.saveProduct.mockRejectedValue(new ApiError(412, true, null, PAGE_BEHIND));
      },
    });
    await screen.findByRole('heading', { level: 2, name: product.name });
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const name = screen.getByRole<HTMLInputElement>('textbox', {
      name: new RegExp(`^${words.lists.columns.name}`),
    });
    await user.type(name, ' mới');
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.newVersion.refused)).toBeTruthy();
    expect(name.value).toBe(`${product.name} mới`);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    await user.click(screen.getByRole('button', { name: words.crash.reload }));
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('a save from a page that is behind, inside a dialog', () => {
  it('says it in the window’s own line and draws no bar over the window, which would cover its title and its close on a phone', async () => {
    atWidth('phone');
    const user = userEvent.setup({ delay: null });
    openApp('/orders/new', {
      language: 'vi',
      override: (spied) => {
        spied.addCustomer.mockRejectedValue(new ApiError(412, true, null, PAGE_BEHIND));
      },
    });
    // a phone's customer is a pick box: its press opens the sheet of choices, the add at its foot
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.customer}`) }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.lists.customers.newButton,
      }),
    );
    // the sheet of choices gives way to the window of the new customer
    const nameBox = await screen.findByRole('textbox', {
      name: new RegExp(`^${words.lists.columns.name}`),
    });
    const dialog = within(nameBox.closest<HTMLElement>('[role="dialog"]')!);
    await user.type(nameBox, 'Cô Ba');
    await user.click(dialog.getByRole('button', { name: words.lists.customers.create }));

    expect(await dialog.findByText(words.newVersion.failed)).toBeTruthy();
    expect(screen.queryByText(words.newVersion.refused)).toBeNull();

    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText(words.newVersion.refused)).toBeTruthy();
  });
});

describe('what holds typed text outside a form says so', () => {
  it('marks the order form open, so the offer waits for it', async () => {
    atWidth('wide');
    openApp('/orders/new', { language: 'vi' });
    await waitFor(() => expect(document.querySelector('[data-open-form]')).not.toBeNull());
  });
});

describe('the console’s offer waits while a value is shown once', () => {
  const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const shownOnce = async (pageIsOld: () => Promise<boolean>) => {
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(pageIsOld).toHaveBeenCalled());
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(screen.queryByText(words.newVersion.offer)).toBeNull();
  };
  const open = (path: string) => {
    atWidth('wide');
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const pageIsOld = vi.fn(() => Promise.resolve(true));
    openApp(path, { operator: true, language: 'vi', pageIsOld });
    return pageIsOld;
  };

  it('a company just made, with its root’s first password', async () => {
    const pageIsOld = open('/operator/clients/new');
    const user = userEvent.setup({ delay: null });
    await user.type(
      await screen.findByLabelText(labelled(words.operator.companyName)),
      'Minh Phát',
    );
    await user.type(screen.getByLabelText(labelled(words.operator.ownerPhone)), '0903123456');
    await user.type(screen.getByLabelText(labelled(words.operator.ownerName)), 'Hoa');
    await user.click(screen.getByRole('button', { name: words.operator.make }));
    await screen.findByRole('dialog', {
      name: new RegExp(words.operator.madeTitle.replace('{{name}}', 'Minh Phát')),
    });
    await shownOnce(pageIsOld);
  });

  it('a root password the app made', async () => {
    const pageIsOld = open('/operator/clients/hoa-sen/root-password');
    const user = userEvent.setup({ delay: null });
    await user.type(
      await screen.findByLabelText(labelled(words.operator.rootCodeLabel)),
      'hoa-sen',
    );
    await user.click(screen.getByRole('button', { name: words.operator.rootSet }));
    await screen.findByRole('textbox', { name: words.invite.message });
    await shownOnce(pageIsOld);
  });

  it('an operator’s join link', async () => {
    const pageIsOld = open('/operator/operators/new');
    const user = userEvent.setup({ delay: null });
    await user.type(await screen.findByLabelText(labelled(words.team.nameLabel)), 'Thu Hà');
    await user.click(screen.getByRole('button', { name: words.team.make }));
    await screen.findByLabelText(words.team.link);
    await shownOnce(pageIsOld);
  });
});
