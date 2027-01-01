import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { PickCard } from './PickCard';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const boxes = [{ id: 'M', name: 'M', of: { size: 'M' } }];

describe('a product’s card', () => {
  it('offers a box alone for a field the products no longer have, as a saved order’s line holds it', async () => {
    draw(
      <PickCard
        name="Áo"
        code="SP-001"
        unit="cái"
        quantity={0}
        open
        grid={{
          names: ['Size'],
          keys: ['size'],
          blocks: [{ id: '', name: 'Size', boxes }],
          fixed: {},
        }}
        texts={{}}
        fields={[]}
        onTexts={vi.fn()}
        onOpen={vi.fn()}
        onAdd={vi.fn()}
        onDrop={vi.fn()}
      />,
      'vi',
    );
    await user.click(
      screen.getByRole('button', { name: words.orders.addPick.replace('{{name}}', 'Size') }),
    );
    // the box for the value, beside the one of the line
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
  });
});
