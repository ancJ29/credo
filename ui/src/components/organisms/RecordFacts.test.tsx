import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { RecordFacts } from './RecordFacts';

describe('a record’s card of facts', () => {
  it('draws the cells given, none for one left out, no group with nothing, and a group’s foot alone', () => {
    draw(
      <RecordFacts
        groups={[
          {
            key: 'one',
            facts: [
              { key: 'a', label: 'Tài xế', value: 'Lan' },
              false,
              undefined,
              { key: 'b', full: true, node: <span>cả hàng</span> },
            ],
          },
          { key: 'none', facts: [false] },
          { key: 'foot', facts: [], foot: <button type="button">Thêm</button> },
        ]}
      />,
      'vi',
    );

    const card = document.querySelector('[data-part="record-facts"]')!;
    expect(card.children).toHaveLength(2);
    expect(card.children[0].children).toHaveLength(2);
    expect(screen.getByText('Tài xế')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thêm' })).toBeTruthy();
  });
});
