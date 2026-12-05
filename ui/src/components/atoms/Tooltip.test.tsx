import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth, withoutHover } from '../../../tests/width';
import { Tooltip } from './Tooltip';

const user = userEvent.setup({ delay: null });
const child = (
  <button type="button" aria-label="Add">
    +
  </button>
);

describe('Tooltip', () => {
  it('on a PC a hover shows the name', async () => {
    draw(<Tooltip label="Add a person">{child}</Tooltip>);

    await user.hover(screen.getByRole('button', { name: 'Add' }));

    expect((await screen.findByRole('tooltip')).textContent).toBe('Add a person');
  });

  it('on a phone nothing but the child is drawn, and the button keeps its name', async () => {
    atWidth('phone');
    const { container } = draw(<Tooltip label="Add a person">{child}</Tooltip>);

    await user.hover(screen.getByRole('button', { name: 'Add' }));
    act(() => screen.getByRole('button', { name: 'Add' }).focus());

    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(container.querySelector('[data-position]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add' }).textContent).toBe('+');
  });

  it('on a device that cannot hover, at a tablet’s width, nothing but the child is drawn', async () => {
    atWidth('rows');
    withoutHover();
    draw(<Tooltip label="Add a person">{child}</Tooltip>);

    await user.hover(screen.getByRole('button', { name: 'Add' }));
    act(() => screen.getByRole('button', { name: 'Add' }).focus());

    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('on a tablet that hovers the name shows, drawn with its arrow where asked and where it stands when not in a portal', async () => {
    atWidth('rows');
    const { container } = draw(
      <Tooltip label="Add a person" withArrow withinPortal={false}>
        {child}
      </Tooltip>,
    );

    await user.hover(screen.getByRole('button', { name: 'Add' }));

    const tip = await screen.findByRole('tooltip');
    expect(container.contains(tip)).toBe(true);
    expect(tip.querySelector('.mantine-Tooltip-arrow')).not.toBeNull();
  });
});
