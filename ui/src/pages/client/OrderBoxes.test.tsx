import { addDays } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { createI18n, DICTIONARIES } from '../../i18n';
import { SendForm } from '../../parts/OrderSend';

const words = DICTIONARIES.vi;

/** The give window is titled by the act and the order it is for, so its name is read by its start. */
const giveTitle = new RegExp(`^${words.orders.confirm}`);

/** The give window's own press: the page's press under it has the same name, so it is read inside the window. */
const giveSubmit = () =>
  within(screen.getByRole('dialog', { name: giveTitle })).getByRole<HTMLButtonElement>('button', {
    name: words.orders.confirmSubmit,
  });
const DRIVER = 'Võ Thanh Tùng';
const draftToday = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;

const nobody = (seesStaff: boolean) =>
  render(
    <MantineProvider env="test">
      <I18nextProvider i18n={createI18n('vi')}>
        <MemoryRouter>
          <SendForm
            drivers={[]}
            driverId=""
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            maxDay={addDays(DEMO_TODAY, 60)}
            seesStaff={seesStaff}
            onDriver={() => {}}
            onDay={() => {}}
          />
        </MemoryRouter>
      </I18nextProvider>
    </MantineProvider>,
  );

describe('the driver box of a step that sends', () => {
  it('says its hint under the boxes when it is given one', () => {
    render(
      <MantineProvider env="test">
        <I18nextProvider i18n={createI18n('vi')}>
          <SendForm
            drivers={[{ id: 'd1', code: 'EMP-0005', name: 'Võ Thanh Tùng' }]}
            driverId=""
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            maxDay={addDays(DEMO_TODAY, 60)}
            hint="Chọn tài xế trước"
            onDriver={() => {}}
            onDay={() => {}}
          />
        </I18nextProvider>
      </MantineProvider>,
    );

    expect(screen.getByText('Chọn tài xế trước')).toBeTruthy();
  });

  it('is drawn as wide as the day box beside it, never at an input’s own width', () => {
    render(
      <MantineProvider env="test">
        <I18nextProvider i18n={createI18n('vi')}>
          <SendForm
            drivers={[{ id: 'd1', code: 'EMP-0005', name: 'Võ Thanh Tùng' }]}
            driverId=""
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            maxDay={addDays(DEMO_TODAY, 60)}
            onDriver={() => {}}
            onDay={() => {}}
          />
        </I18nextProvider>
      </MantineProvider>,
    );

    const box = screen
      .getByRole('combobox', { name: words.orders.driver })
      .closest('[style*="width: 100%"]');
    expect(box).not.toBeNull();
  });

  it('person-in-order: draws exactly as before where the row that adds and the person added are left out, or given as none: the same markup, and no row in the list', async () => {
    const drivers = [{ id: 'd1', code: 'EMP-0005', name: 'Võ Thanh Tùng' }];
    const form = (more: Partial<Parameters<typeof SendForm>[0]>) => (
      <MantineProvider env="test">
        <I18nextProvider i18n={createI18n('vi')}>
          <SendForm
            drivers={drivers}
            driverId="d1"
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            maxDay={addDays(DEMO_TODAY, 60)}
            onDriver={() => {}}
            onDay={() => {}}
            {...more}
          />
        </I18nextProvider>
      </MantineProvider>
    );
    // the library's generated ids differ from one draw to the next
    const markup = (more: Partial<Parameters<typeof SendForm>[0]>) => {
      const html = render(form(more)).container.innerHTML.replace(
        /mantine-[a-z0-9]+|:r[0-9a-z]+:|_r_[0-9a-z]+_/g,
        '#',
      );
      cleanup();
      return html;
    };

    expect(markup({ add: undefined, added: null })).toBe(markup({}));
    expect(markup({ added: undefined })).toBe(markup({}));
    // and "as before" is a fixed shape, not only the same as today's other draw: the driver's box, the day's box and its hidden value, in this order, each as wide as the day box beside it, and no line, link, button or alert
    const { container } = render(form({}));
    const root = container.querySelector('.mantine-Stack-root')!;
    expect(
      [...root.children].map(
        (one) => `${one.tagName}:${one.querySelector('label')?.textContent ?? ''}`,
      ),
    ).toEqual([`DIV:${words.orders.driver} *`, `DIV:${words.orders.sendDay}`, 'INPUT:']);
    expect(root.querySelectorAll('a, button, [role=alert]')).toHaveLength(0);
    expect((root.firstElementChild as HTMLElement).style.width).toBe('100%');
    cleanup();
    render(form({}));
    await userEvent.click(screen.getByRole('combobox', { name: words.orders.driver }));
    expect(await screen.findAllByRole('option')).toHaveLength(1);
    expect(screen.queryByRole('option', { name: words.staff.add })).toBeNull();
  });

  it('says "no name entered yet" under the code of a driver who has no name, and the name’s own code for a named one', async () => {
    render(
      <MantineProvider env="test">
        <I18nextProvider i18n={createI18n('vi')}>
          <SendForm
            drivers={[
              { id: 'd1', code: 'NV-005', name: 'NV-005' },
              { id: 'd2', code: 'EMP-0005', name: 'Võ Thanh Tùng' },
            ]}
            driverId=""
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            maxDay={addDays(DEMO_TODAY, 60)}
            onDriver={() => {}}
            onDay={() => {}}
          />
        </I18nextProvider>
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole('combobox', { name: words.orders.driver }));

    const unnamed = (await screen.findAllByRole('option')).find((one) =>
      one.textContent?.includes('NV-005'),
    )!;
    expect(unnamed.textContent).toContain(words.staffNames.notNamed);
    const named = screen.getAllByRole('option').find((one) => one.textContent?.includes('Tùng'))!;
    expect(named.textContent).toContain('EMP-0005');
  });

  it('with nobody to choose, says so and opens the staff list for whoever may see the staff', () => {
    nobody(true);

    expect(screen.getByText(words.orders.noDrivers)).toBeDefined();
    expect(screen.getByRole('link', { name: words.orders.openStaff }).getAttribute('href')).toBe(
      '/staff',
    );
  });

  it('with nobody to choose, offers no way on to whoever may not see the staff', () => {
    nobody(false);

    expect(screen.getByText(words.orders.noDrivers)).toBeDefined();
    expect(screen.queryByRole('link', { name: words.orders.openStaff })).toBeNull();
  });

  it('hands on no driver, never null, when the chosen driver is pressed off (a drop-down that lets a chosen option go)', async () => {
    const user = userEvent.setup({ delay: null });
    const onDriver = vi.fn();
    // Mantine's own default, not the app's theme: here a chosen option can be pressed off.
    render(
      <MantineProvider env="test">
        <I18nextProvider i18n={createI18n('vi')}>
          <SendForm
            drivers={[{ id: 'd1', code: 'EMP-0005', name: 'Võ Thanh Tùng' }]}
            driverId="d1"
            day={DEMO_TODAY}
            minDay={DEMO_TODAY}
            maxDay={addDays(DEMO_TODAY, 60)}
            onDriver={onDriver}
            onDay={() => {}}
          />
        </I18nextProvider>
      </MantineProvider>,
    );

    await choose(user, screen.getByRole('combobox', { name: words.orders.driver }), named(DRIVER));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('');
  });

  it('keeps the driver on a second press of the chosen driver, and Confirm stays on', async () => {
    openApp(`/orders/${draftToday.id}`, { as: 'EMP-0001', language: 'vi', confirmed: true });
    const user = userEvent.setup({ delay: null });
    // the confirm's press opens the dialog that holds the boxes
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const box = await screen.findByRole('combobox', { name: words.orders.driver });
    const confirm = giveSubmit();
    expect(confirm.hasAttribute('disabled')).toBe(true);

    await choose(user, box, named(DRIVER));
    expect((box as HTMLInputElement).value).toBe(DRIVER);
    expect(confirm.hasAttribute('disabled')).toBe(false);

    await choose(user, box, named(DRIVER));

    expect((box as HTMLInputElement).value).toBe(DRIVER);
    expect(confirm.hasAttribute('disabled')).toBe(false);
  });
});
