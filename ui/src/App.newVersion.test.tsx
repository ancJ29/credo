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
    const name = screen.getByRole<HTMLInputElement>('textbox', {
      name: words.lists.columns.name,
    });
    await user.type(name, ' mới');
    await user.click(screen.getByRole('button', { name: words.lists.products.save }));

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
    await user.click(
      await screen.findByLabelText(new RegExp(`^${words.orders.customer}`), {
        selector: 'input, select, textarea',
      }),
    );
    await user.click(
      await within(await screen.findByRole('listbox')).findByRole('option', {
        name: words.lists.customers.newButton,
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(
      dialog.getByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
      'Cô Ba',
    );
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
