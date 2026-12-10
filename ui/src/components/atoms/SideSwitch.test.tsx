import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { SideSwitch } from './SideSwitch';

const sides = [
  { value: 'to', label: 'Done to' },
  { value: 'by', label: 'Done by' },
];

describe('SideSwitch', () => {
  it('draws each side by its words under the name it is given, the chosen one marked', () => {
    draw(<SideSwitch label="History" value="by" sides={sides} onChange={vi.fn()} />);

    expect(screen.getByRole('radiogroup', { name: 'History' })).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Done by' }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Done to' }).checked).toBe(false);
  });

  it('tells which side was pressed, and nothing for the side already chosen', async () => {
    const onChange = vi.fn();
    draw(<SideSwitch label="History" value="to" sides={sides} onChange={onChange} />);

    await userEvent.click(screen.getByText('Done to'));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('Done by'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('by');
  });

  it('draws a side’s count after its words, in muted text, only where it is given one', () => {
    draw(
      <SideSwitch
        label="Status"
        value="a"
        sides={[
          { value: 'a', label: 'Working', count: 7 },
          { value: 'b', label: 'Locked', count: 0 },
          { value: 'c', label: 'All' },
        ]}
        onChange={vi.fn()}
      />,
    );

    const working = screen.getByRole('radio', { name: 'Working 7' });
    expect(working).toBeDefined();
    expect(screen.getByText('7').getAttribute('style')).toContain('var(--credo-text-muted)');
    expect(screen.getByRole('radio', { name: 'Locked 0' })).toBeDefined();
    expect(screen.getByRole('radio', { name: 'All' })).toBeDefined();
  });

  it('has segments 44 px tall on a phone and a tablet, inside the control’s padding, and keeps its size from 1200', () => {
    const wide = draw(<SideSwitch label="History" value="by" sides={sides} onChange={vi.fn()} />);
    const label = () => screen.getByText('Done by');
    expect(label().getAttribute('style') ?? '').not.toContain('min-height');
    wide.unmount();
    atWidth('phone');
    draw(<SideSwitch label="History" value="by" sides={sides} onChange={vi.fn()} />);
    expect(label().closest('label')?.getAttribute('style') ?? '').toContain('min-height');
  });

  it('centres the words of a 44 px segment, which flex would otherwise set at the left', () => {
    atWidth('phone');
    draw(<SideSwitch label="History" value="by" sides={sides} onChange={vi.fn()} />);
    expect(screen.getByText('Done by').closest('label')?.getAttribute('style') ?? '').toContain(
      'justify-content: center',
    );
  });

  it('has them 44 px tall on a tablet too', () => {
    atWidth('rows');
    draw(<SideSwitch label="History" value="by" sides={sides} onChange={vi.fn()} />);
    expect(screen.getByText('Done by').closest('label')?.getAttribute('style') ?? '').toContain(
      'min-height',
    );
  });
});
