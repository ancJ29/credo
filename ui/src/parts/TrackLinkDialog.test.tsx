import { TRACKING_OFF } from '@credo/shared';
import { DEMO_CONFIG, DEMO_CUSTOMERS } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../tests/open';
import { unhurried } from '../../tests/taps';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi.track;
const all = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const customer = DEMO_CUSTOMERS[0];
const page = `/customers/${customer.id}`;

const tracking = (_spied: Spied, original: Api) =>
  void original.saveConfig({ ...DEMO_CONFIG, customerTracking: { on: true } }, 'v1');

const press = () => screen.queryByRole('button', { name: words.send });
const window_ = () => within(screen.getByRole('dialog'));
const message = () => window_().findByRole<HTMLTextAreaElement>('textbox');
const open = async () => {
  await user.click(await screen.findByRole('button', { name: words.send }));
  return await message();
};

beforeEach(() => {
  hideByWidthNow();
  atWidth('wide');
});

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('the press that sends a customer their link', () => {
  it.each(['phone', 'wide'] as const)(
    'stands on a customer’s page at %s only where the company ticked it',
    async (width) => {
      atWidth(width);
      openApp(page, { language: 'vi', override: tracking });
      // a phone holds it in "⋯"
      if (width === 'phone') {
        await user.click(await screen.findByRole('button', { name: all.person.moreActs }));
        await user.click(await screen.findByText(words.send));
        expect((await message()).value).toContain('/track?');
      } else expect((await open()).value).toContain('/track?');
    },
  );

  it('is not drawn with the setting off', async () => {
    openApp(page, { language: 'vi' });
    expect(await screen.findByRole('button', { name: all.person.edit })).toBeTruthy();
    expect(press()).toBeNull();
  });

  it('is not drawn to whoever may edit customers and see no orders', async () => {
    openApp(page, {
      language: 'vi',
      override: (spied, original) => {
        tracking(spied, original);
        spied.me.mockResolvedValue({
          user: {
            name: 'Sửa',
            root: false,
            permissions: { 'customers.canView': true, 'customers.canEdit': true },
          },
        });
      },
    });
    expect(await screen.findByRole('button', { name: all.person.edit })).toBeTruthy();
    expect(press()).toBeNull();
  });
});

describe('the window of a customer’s link', () => {
  it('holds the message with the link, what it opens and until when, the code, the share and the copy', async () => {
    const share = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { share });
    openApp(page, { language: 'vi', override: tracking });
    const box = await open();
    await user.click(box);
    expect(box.selectionEnd).toBe(box.value.length);
    expect(box.value).toContain('gửi bạn đường dẫn theo dõi đơn hàng:');
    expect(box.value).toContain(`/track?client-code=demo#${customer.id}.`);
    expect(window_().getByText(words.anyone)).toBeTruthy();
    expect(window_().getByText(/^Dùng được đến \d\d\/\d\d\/\d{4}$/)).toBeTruthy();
    await user.click(window_().getByRole('button', { name: words.qr }));
    expect(window_().getByRole('img', { name: words.qr, hidden: true })).toBeTruthy();
    await user.click(window_().getByRole('button', { name: all.invite.send }));
    expect(share).toHaveBeenCalledOnce();
    // the sheet closed by the person says nothing
    share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
    await user.click(window_().getByRole('button', { name: all.invite.send }));
    expect(window_().queryByText(all.invite.sendFailed)).toBeNull();
    share.mockRejectedValueOnce(new Error('no'));
    await user.click(window_().getByRole('button', { name: all.invite.send }));
    expect(await window_().findByText(all.invite.sendFailed)).toBeTruthy();
    await user.click(window_().getByRole('button', { name: all.invite.copy }));
    expect(await navigator.clipboard.readText()).toBe(box.value);
    delete (navigator as { share?: unknown }).share;
  });

  it('turns the link off after asking once, and makes a new one', async () => {
    const { api } = openApp(page, { language: 'vi', override: tracking });
    const first = (await open()).value;
    await user.click(window_().getByRole('button', { name: words.off }));
    expect(window_().getByText(words.offAsk)).toBeTruthy();
    await user.click(window_().getByRole('button', { name: all.parts.cancel }));
    expect(api.removeTrackingLink).not.toHaveBeenCalled();
    await user.click(window_().getByRole('button', { name: words.off }));
    await user.click(window_().getByRole('button', { name: words.off }));
    expect(await window_().findByText(words.turnedOff)).toBeTruthy();
    expect(api.giveTrackingLink).toHaveBeenCalledOnce();
    await user.click(window_().getByRole('button', { name: words.again }));
    const next = await message();
    expect(next.value).not.toBe(first);
    expect(api.giveTrackingLink).toHaveBeenCalledTimes(2);
  });

  it('offers to try a link again that could not be made', async () => {
    openApp(page, { language: 'vi', cue: 'giveTrackingLink:503', override: tracking });
    await user.click(await screen.findByRole('button', { name: words.send }));
    expect(await window_().findByText(words.failed)).toBeTruthy();
    await user.click(window_().getByRole('button', { name: all.common.retry }));
    expect(await message()).toBeTruthy();
  });

  it('says the company turned the links off since the page was drawn, with nothing to try again', async () => {
    openApp(page, {
      language: 'vi',
      override: (spied, original) => {
        tracking(spied, original);
        spied.giveTrackingLink.mockRejectedValue(new ApiError(400, false, null, TRACKING_OFF));
      },
    });
    await user.click(await screen.findByRole('button', { name: words.send }));
    expect(await window_().findByText(words.settingOff)).toBeTruthy();
    expect(window_().queryByText(words.failed)).toBeNull();
    expect(window_().queryByRole('button', { name: all.common.retry })).toBeNull();
    await user.click(window_().getAllByRole('button', { name: all.parts.close }).at(-1)!);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says a link that could not be turned off, and closes', async () => {
    openApp(page, { language: 'vi', cue: 'removeTrackingLink:503', override: tracking });
    await open();
    await user.click(window_().getByRole('button', { name: words.off }));
    await user.click(window_().getByRole('button', { name: words.off }));
    expect(await window_().findByText(words.offFailed)).toBeTruthy();
    await user.click(window_().getByRole('button', { name: all.parts.cancel }));
    await user.click(window_().getByRole('button', { name: 'Đóng' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
