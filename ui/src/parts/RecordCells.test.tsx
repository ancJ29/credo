import type { CustomField, OrderCustomer } from '@credo/shared';
import { renderHook, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { CustomerFact, useOwnGroup } from './RecordCells';

const words = DICTIONARIES.en;

describe('a record’s card', () => {
  it('marks a walk-in buyer, and does not say they cannot be reached', () => {
    const buyer = { walkIn: true, name: 'Cô Ba', extra: {} } as unknown as OrderCustomer;
    draw(<CustomerFact page={{} as PageProps} customer={buyer} />);
    expect(screen.getByText(words.orders.walkIn)).toBeTruthy();
    expect(screen.queryByText(words.contact.none)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('gives each own value a cell up to eight, and one fold for more', () => {
    const fields: CustomField[] = Array.from({ length: 9 }, (_, at) => ({
      key: `f${at}`,
      label: { vi: `F${at}`, en: `F${at}` },
      kind: 'text',
      options: [],
      inList: false,
    }));
    const extra = Object.fromEntries(fields.map(({ key }) => [key, 'x']));
    const { result } = renderHook(() => useOwnGroup());
    expect(result.current([{ fields: fields.slice(1), extra }]).facts).toHaveLength(8);
    expect(result.current([{ fields, extra }]).facts).toHaveLength(1);
  });
});
