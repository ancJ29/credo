import { FLOW_COLOURS, type FlowColour } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { flowTone } from '../design-system/tokens';
import { DICTIONARIES } from '../i18n';
import { ColourPicker } from './ColourPicker';

const user = userEvent.setup({ delay: null });
/** A colour value as the page reads it back from an element's style (jsdom writes hex as `rgb(…)`). */
const asRead = (value: string) => {
  const probe = document.createElement('span');
  probe.style.background = value;
  return probe.style.background;
};
const trigger = (name: string, language: 'vi' | 'en' = 'vi') =>
  screen.getByRole('button', {
    name: DICTIONARIES[language].flow.edit.colourOf.replace('{{name}}', name),
  });
const group = (name: string, language: 'vi' | 'en' = 'vi') =>
  screen.findByRole('group', {
    name: DICTIONARIES[language].flow.edit.colourOf.replace('{{name}}', name),
  });

describe('ColourPicker', () => {
  it('status-colors#S3: shows the colour as a swatch with its name and its code name, named for the status, closed until it is pressed', () => {
    draw(<ColourPicker value="hue-4" name="Chờ giao" keys onChange={() => undefined} />, 'vi');
    const press = trigger('Chờ giao');
    expect(press.getAttribute('aria-expanded')).toBe('false');
    // the colour's name in the language read, then its code name
    expect(press.textContent).toBe('Hồng' + 'hue-4');
    expect(press.querySelector<HTMLElement>('span[aria-hidden]')?.style.background).toBe(
      asRead(flowTone('hue-4')!.solid),
    );
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('for one who writes no file, names each colour alone, in the trigger and in the swatches', async () => {
    draw(<ColourPicker value="hue-3" name="Đang giao" onChange={() => undefined} />, 'vi');
    expect(trigger('Đang giao').textContent).toBe(flowTone('hue-3')!.label.vi);
    await user.click(trigger('Đang giao'));
    expect(
      within(await group('Đang giao'))
        .getAllByRole('button')
        .map((one) => one.getAttribute('aria-label')),
    ).toEqual(FLOW_COLOURS.map((colour) => flowTone(colour)!.label.vi));
  });

  it('status-colors#S3: names the colour in English where English is read', () => {
    draw(<ColourPicker value="success" name="Done" keys onChange={() => undefined} />, 'en');
    expect(trigger('Done', 'en').textContent).toBe('Green' + 'success');
  });

  it('status-colors#S3: opens the thirteen swatches in the design’s order, each named by its colour and its code, the chosen one alone pressed and ticked', async () => {
    draw(<ColourPicker value="hue-3" name="Đang giao" keys onChange={() => undefined} />, 'vi');
    await user.click(trigger('Đang giao'));
    expect(trigger('Đang giao').getAttribute('aria-expanded')).toBe('true');
    const swatches = within(await group('Đang giao')).getAllByRole('button');
    expect(swatches.map((one) => one.getAttribute('aria-label'))).toEqual(
      FLOW_COLOURS.map((colour) => `${flowTone(colour)!.label.vi} (${colour})`),
    );
    expect(FLOW_COLOURS).toHaveLength(13);
    const pressed = swatches.filter((one) => one.getAttribute('aria-pressed') === 'true');
    expect(pressed.map((one) => one.getAttribute('aria-label'))).toEqual(['Tím (hue-3)']);
    expect(pressed[0].getAttribute('data-chosen')).toBe('true');
    expect(pressed[0].querySelector('svg')).not.toBeNull();
    // each swatch is drawn in the colour's solid value; the others carry no ring and no tick
    for (const [at, colour] of FLOW_COLOURS.entries()) {
      expect(swatches[at].querySelector<HTMLElement>('span')?.style.background).toBe(
        asRead(flowTone(colour)!.solid),
      );
    }
    const others = swatches.filter((one) => one !== pressed[0]);
    expect(others.every((one) => one.getAttribute('data-chosen') === null)).toBe(true);
    expect(others.some((one) => one.querySelector('svg') !== null)).toBe(false);
  });

  it('status-colors#S3: names the swatches in English where English is read', async () => {
    draw(<ColourPicker value="info" name="Done" keys onChange={() => undefined} />, 'en');
    await user.click(trigger('Done', 'en'));
    const names = within(await group('Done', 'en'))
      .getAllByRole('button')
      .map((one) => one.getAttribute('aria-label'));
    expect(names[0]).toBe('Blue (info)');
    expect(names[4]).toBe('Slate (hue-1)');
  });

  it('status-colors#S3: a choice sends the one colour name and closes the picker, and a press on the trigger opens and closes it', async () => {
    const onChange = vi.fn();
    draw(<ColourPicker value="info" name="Mới" keys onChange={onChange} />, 'vi');
    await user.click(trigger('Mới'));
    await user.click(within(await group('Mới')).getByRole('button', { name: /\(hue-7\)$/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('hue-7');
    expect(screen.queryByRole('group')).toBeNull();
    expect(trigger('Mới').getAttribute('aria-expanded')).toBe('false');
    // the trigger toggles
    await user.click(trigger('Mới'));
    expect(await group('Mới')).toBeTruthy();
    await user.click(trigger('Mới'));
    expect(screen.queryByRole('group')).toBeNull();
    // the same colour chosen again is still sent: the page decides what is no change
    await user.click(trigger('Mới'));
    await user.click(within(await group('Mới')).getByRole('button', { name: /\(info\)$/ }));
    expect(onChange).toHaveBeenLastCalledWith('info');
  });

  it('status-colors#S3: moves the ring and the trigger with the value the page holds', async () => {
    function Held() {
      const [value, setValue] = useState<FlowColour>('danger');
      return <ColourPicker value={value} name="Hủy" onChange={setValue} keys />;
    }
    draw(<Held />, 'vi');
    expect(trigger('Hủy').textContent).toBe('Đỏ' + 'danger');
    await user.click(trigger('Hủy'));
    await user.click(within(await group('Hủy')).getByRole('button', { name: /\(warning\)$/ }));
    expect(trigger('Hủy').textContent).toBe('Hổ phách' + 'warning');
    await user.click(trigger('Hủy'));
    const pressed = within(await group('Hủy'))
      .getAllByRole('button')
      .filter((one) => one.getAttribute('aria-pressed') === 'true');
    expect(pressed.map((one) => one.getAttribute('aria-label'))).toEqual(['Hổ phách (warning)']);
  });

  it('status-colors#S3: a stored name that is none of the thirteen shows as written, with no ground, and no swatch is the chosen', async () => {
    draw(
      <ColourPicker
        value={'constructor' as FlowColour}
        name="Cũ"
        onChange={() => undefined}
        keys
      />,
      'vi',
    );
    const press = trigger('Cũ');
    expect(press.textContent).toBe('constructor' + 'constructor');
    expect(press.querySelector<HTMLElement>('span[aria-hidden]')?.style.background).toBe('');
    await user.click(press);
    const swatches = within(await group('Cũ')).getAllByRole('button');
    expect(swatches.some((one) => one.getAttribute('aria-pressed') === 'true')).toBe(false);
  });
});
