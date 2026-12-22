import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { BarPress } from './BarPress';

describe('BarPress', () => {
  it('is a press that acts, and a link where it has an address', async () => {
    const press = vi.fn();
    draw(
      <>
        <BarPress tone="main" icon={<svg />} onClick={press}>
          Go
        </BarPress>
        <BarPress tone="plain" icon={<svg />} to="/list">
          List
        </BarPress>
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(press).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'List' }).getAttribute('href')).toBe('/list');
  });

  it('takes its colours from the tone, a status’s solid for a success or a danger, and none for the main one', () => {
    draw(
      <>
        <BarPress tone="main" icon={<svg />}>
          Main
        </BarPress>
        <BarPress tone="plain" icon={<svg />}>
          Plain
        </BarPress>
        <BarPress tone="success" stepColour="hue-9" icon={<svg />}>
          Success
        </BarPress>
        <BarPress tone="danger" icon={<svg />}>
          Danger
        </BarPress>
      </>,
    );
    const bg = (name: string) =>
      screen.getByRole('button', { name }).style.getPropertyValue('--button-bg');
    expect(bg('Main')).toBe('');
    expect(bg('Plain')).not.toBe('');
    expect(bg('Success')).not.toBe('');
    expect(bg('Danger')).not.toBe('');
    expect(bg('Success')).not.toBe(bg('Danger'));
  });

  it('is as wide as its words where it is auto: its own class, beside the full-width one', () => {
    draw(
      <>
        <BarPress tone="plain" auto icon={<svg />}>
          Wide
        </BarPress>
        <BarPress tone="plain" icon={<svg />}>
          Full
        </BarPress>
      </>,
    );
    const wide = screen.getByRole('button', { name: 'Wide' }).className.split(' ');
    const full = screen.getByRole('button', { name: 'Full' }).className.split(' ');
    expect(wide.length).toBe(full.length + 1);
    // inline, since the bottom bar's first-child rule would win over the class
    expect(screen.getByRole('button', { name: 'Wide' }).style.width).toBe('auto');
    expect(screen.getByRole('button', { name: 'Full' }).style.width).toBe('');
  });

  it('takes no press while it is disabled', async () => {
    const press = vi.fn();
    draw(
      <BarPress tone="plain" disabled onClick={press} icon={<svg />}>
        Off
      </BarPress>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Off' }));
    expect(press).not.toHaveBeenCalled();
  });
});
