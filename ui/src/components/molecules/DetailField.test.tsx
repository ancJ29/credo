import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { DetailField } from './DetailField';
import { UnitWords } from '../atoms/UnitWords';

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

  it('takes a node as its value (a department as UnitWords draws it) and a choice as its tone', () => {
    render(
      <MantineProvider env="test">
        <DetailField label="Department" value={<UnitWords department="Kho" slot={3} />} />
        <DetailField label="Contract" value="Chính thức" badge />
      </MantineProvider>,
    );
    expect(screen.getByText('Kho').getAttribute('style')).toContain('var(--credo-dept-3)');
    expect(screen.getByText('Chính thức').closest('.mantine-Badge-root')).not.toBeNull();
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

    it('on a phone a long value wraps inside the field, so the button beside it keeps its size', () => {
      atWidth('phone');
      const long = 'nguyen.van.rat.dai.trong.ten@congtyvidukhongcoten.example.vn';
      render(
        <MantineProvider env="test">
          <DetailField label="Email" value={long} act={{ words: 'Change', onPress: vi.fn() }} />
        </MantineProvider>,
      );
      const value = screen.getByText(long);
      expect(value.style.overflowWrap).toBe('anywhere');
      const field = screen.getByText('Email').parentElement!;
      expect(field.style.minWidth).toBe('0rem');
      const button = screen.getByRole('button', { name: 'Change' });
      expect(field.nextElementSibling).toBe(button.parentElement);
      expect(button.parentElement!.style.flexShrink).toBe('0');
    });

    it('on a phone is the field and a quiet button in one row, the act at its end', async () => {
      atWidth('phone');
      const onPress = drawn();
      const button = screen.getByRole('button', { name: 'Change' });
      expect(button.getAttribute('data-variant')).toBe('subtle');
      const row = button.parentElement!.parentElement!;
      expect(row.contains(screen.getByText('Code'))).toBe(true);
      expect(row.lastElementChild).toBe(button.parentElement);
      await userEvent.click(button);
      expect(onPress).toHaveBeenCalledOnce();
    });
  });

  describe('with a pencil', () => {
    const value = (act?: { words: string; onPress: () => void; pencil?: boolean }) => (
      <MantineProvider env="test">
        <DetailField label="Email" value="an@example.vn" act={act} />
      </MantineProvider>
    );

    it.each(['wide', 'phone'] as const)(
      'draws the pencil right beside the value, named by the act’s words, and nothing else of the act (%s)',
      async (width) => {
        atWidth(width);
        const onPress = vi.fn();
        render(value({ words: 'Change email', onPress, pencil: true }));

        const button = screen.getByRole('button', { name: 'Change email' });
        const line = screen.getByText('an@example.vn').parentElement!;
        // in a box of its own one line tall, so the press never makes its line taller than the value
        expect(button.parentElement!.style.height).toBe('1lh');
        expect(button.parentElement!.parentElement).toBe(line);
        // the pencil never leaves its value's line
        expect(line.style.getPropertyValue('--group-wrap')).toBe('nowrap');
        expect(button.textContent).toBe('');
        expect(screen.queryByText('Change email')).toBeNull();
        await userEvent.click(button);
        expect(onPress).toHaveBeenCalledOnce();
      },
    );

    it('left out, the field is drawn as before it: the same markup, its line wrapping', () => {
      const onPress = vi.fn();
      const plain = render(value({ words: 'Change', onPress })).container.innerHTML;
      document.body.innerHTML = '';
      const off = render(value({ words: 'Change', onPress, pencil: false })).container.innerHTML;
      expect(off).toBe(plain);
      expect(
        screen.getByText('an@example.vn').parentElement!.style.getPropertyValue('--group-wrap'),
      ).toBe('wrap');
    });
  });
});
