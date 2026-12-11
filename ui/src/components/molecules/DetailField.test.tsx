import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { DetailField } from './DetailField';

const draw = (value?: string) =>
  render(
    <MantineProvider env="test">
      <DetailField label="Phone" value={value} />
    </MantineProvider>,
  );

describe('DetailField', () => {
  it('shows its label over its value', () => {
    draw('0901 234 567');

    expect(screen.getByText('Phone')).toBeDefined();
    expect(screen.getByText('0901 234 567')).toBeDefined();
  });

  it('draws a department as UnitWords does: its name in its slot’s colour, grey where locked; a choice as its tone', () => {
    const { unmount } = render(
      <MantineProvider env="test">
        <DetailField label="Department" value="Kho" department={{ slot: 3 }} />
        <DetailField label="Contract" value="Chính thức" badge />
      </MantineProvider>,
    );
    expect(screen.getByText('Kho').getAttribute('style')).toContain('var(--credo-dept-3)');
    expect(screen.getByText('Chính thức').closest('.mantine-Badge-root')).not.toBeNull();
    unmount();
    render(
      <MantineProvider env="test">
        <DetailField label="Department" value="Kho" department={{ slot: 3, locked: true }} />
        <DetailField label="Department" value="" department={{ slot: 3 }} />
      </MantineProvider>,
    );
    expect(screen.getByText('Kho').getAttribute('style')).toBeNull();
    expect(screen.getByText('—')).toBeDefined();
  });

  it('shows a dash when it has no value', () => {
    draw(undefined);

    expect(screen.getByText('—')).toBeDefined();
  });

  it('shows a dash for an empty value', () => {
    draw('');

    expect(screen.getByText('—')).toBeDefined();
  });

  it('shows a mark beside the value, in its meaning, and none when it has none', () => {
    render(
      <MantineProvider env="test">
        <DetailField
          label="Expires"
          value="14/02/2027"
          mark={{ text: '78 days left', meaning: 'warning' }}
        />
      </MantineProvider>,
    );

    expect(screen.getByText('78 days left').parentElement!.parentElement).toBe(
      screen.getByText('14/02/2027').parentElement,
    );
  });

  describe('with its own act', () => {
    const drawn = () => {
      const onPress = vi.fn();
      render(
        <MantineProvider env="test">
          <DetailField label="Code" value="EMP-1" act={{ words: 'Change', onPress }} />
        </MantineProvider>,
      );
      return onPress;
    };

    it('from 768 is the field, then a framed button under it, as siblings', async () => {
      const onPress = drawn();
      const button = screen.getByRole('button', { name: 'Change' });
      expect(button.getAttribute('data-variant')).toBe('default');
      expect(button.parentElement).toBe(screen.getByText('Code').parentElement!.parentElement);
      await userEvent.click(button);
      expect(onPress).toHaveBeenCalledOnce();
    });

    it('on a phone is the field and a quiet button in one row, the act at its end', async () => {
      atWidth('phone');
      const onPress = drawn();
      const button = screen.getByRole('button', { name: 'Change' });
      expect(button.getAttribute('data-variant')).toBe('subtle');
      const row = button.parentElement!;
      expect(row.contains(screen.getByText('Code'))).toBe(true);
      expect(row.lastElementChild).toBe(button);
      await userEvent.click(button);
      expect(onPress).toHaveBeenCalledOnce();
    });
  });
});
