import { DEMO_DELIVERIES, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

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
  it('draws the picture whole, at most 280 px high and centred, under a heading the size of the page’s others', async () => {
    atWidth('phone');
    openApp(`/my-deliveries/${waiting.day}/${waiting.id}`, { as: 'EMP-0005' });
    await userEvent.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());

    const image = await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    expect(image.getAttribute('style')).toContain('max-height: calc(17.5rem');
    expect(image.getAttribute('style')).toContain('contain');
    expect(image.getAttribute('style')).toContain('align-self: center');
    const heading = screen.getByRole('heading', { level: 3, name: words.myDeliveries.photoTitle });
    const other = screen.getByRole('heading', { level: 3, name: words.orders.customer });
    expect(heading.getAttribute('style')).toBe(other.getAttribute('style'));
    expect(heading.getAttribute('style')).toBeTruthy();
  });

  it('brings Send and Take again into view once the picture has loaded, again for a second one, and never before one', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    openApp(`/my-deliveries/${waiting.day}/${waiting.id}`, { as: 'EMP-0005' });
    const camera = await screen.findByLabelText(words.myDeliveries.photoField);
    await screen.findByRole('button', { name: words.myDeliveries.deliver });
    expect(scroll).not.toHaveBeenCalled();

    await userEvent.upload(camera, picture());
    const image = await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    // taken but not yet loaded: its height is not known, nothing moves
    expect(scroll).not.toHaveBeenCalled();
    fireEvent.load(image);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith({ block: 'end' });
    const send = screen.getByRole('button', { name: words.myDeliveries.send });
    const again = screen.getByRole('button', { name: words.myDeliveries.again });
    expect(scroll.mock.contexts[0]).toBe(send.parentElement);
    expect(scroll.mock.contexts[0]).toBe(again.parentElement);

    await userEvent.upload(camera, picture());
    fireEvent.load(await screen.findByRole('img', { name: words.myDeliveries.photoAlt }));
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('does nothing where the browser has no scrollIntoView', async () => {
    openApp(`/my-deliveries/${waiting.day}/${waiting.id}`, { as: 'EMP-0005' });
    await userEvent.upload(await screen.findByLabelText(words.myDeliveries.photoField), picture());
    fireEvent.load(await screen.findByRole('img', { name: words.myDeliveries.photoAlt }));
    expect(screen.getByRole('button', { name: words.myDeliveries.send })).toBeTruthy();
  });
});
