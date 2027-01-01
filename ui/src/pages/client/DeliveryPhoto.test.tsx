import { DEFAULT_LINE } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.en;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.driver.code === 'EMP-0005' && one.state === 'waiting',
)!;
const picture = () => {
  const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
  return new File([bytes], 'photo.png', { type: 'image/png' });
};

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('the photo and its buttons on one screen', () => {
  it('draws the picture with its count, Send in the driver’s fixed bar and one more photo in the page, the way to take the first gone', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${waiting.id}`, { as: 'EMP-0005' });
    const bar = await screen.findByTestId('bottom-bar');
    // the start is at the foot while it is not taken, the way to the photo in the page
    await within(bar).findByRole('button', { name: DEFAULT_LINE.left!.note.act!.en });
    expect(screen.getByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
    await userEvent.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());

    const image = await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    expect(image.closest('[data-testid="bottom-bar"]')).toBeNull();
    expect(screen.getByText('Photo 1/5')).toBeTruthy();
    expect(within(bar).getByRole('button', { name: words.myDeliveries.send })).toBeTruthy();
    const more = screen.getByRole('button', { name: words.myDeliveries.addPhoto });
    expect(more.closest('[data-testid="bottom-bar"]')).toBeNull();
    expect(within(bar).queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
  });

  it('moves nothing when the picture has loaded, again for a second one: the presses are in the fixed bar, so no view is scrolled to them', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    openApp(`/my-deliveries/${waiting.id}`, { as: 'EMP-0005' });
    const camera = await screen.findByLabelText(words.myDeliveries.photoField);
    await screen.findByRole('button', { name: words.myDeliveries.deliver });

    await userEvent.upload(camera, picture());
    fireEvent.load(await screen.findByRole('img', { name: words.myDeliveries.photoAlt }));
    expect(screen.getByRole('button', { name: words.myDeliveries.send })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.myDeliveries.addPhoto })).toBeTruthy();

    await userEvent.upload(camera, picture());
    fireEvent.load(await screen.findByRole('img', { name: words.myDeliveries.photoAlt }));
    expect(scroll).not.toHaveBeenCalled();
  });

  it('draws the same where the browser has no scrollIntoView', async () => {
    openApp(`/my-deliveries/${waiting.id}`, { as: 'EMP-0005' });
    await userEvent.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());
    fireEvent.load(await screen.findByRole('img', { name: words.myDeliveries.photoAlt }));
    expect(screen.getByRole('button', { name: words.myDeliveries.send })).toBeTruthy();
  });
});
