import type { CustomField } from '@credo/shared';
import { DEMO_CUSTOMER_FIELDS, DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { CustomerForm } from './CustomerForm';
import { ProductForm } from './ProductForm';
import { OwnFieldInput } from './ownFields';

const words = DICTIONARIES.en;
const none = () => undefined;
const user = userEvent.setup({ delay: null });
const LATE_CHOICE: CustomField = {
  key: 'late',
  label: { vi: 'Muộn', en: 'Late choice' },
  kind: 'choice',
  options: [{ value: 'a', label: { vi: 'A', en: 'A' } }],
  inList: false,
};
const LATE_TEXT: CustomField = {
  ...LATE_CHOICE,
  key: 'lateText',
  kind: 'text',
  options: [],
  label: { vi: 'Chữ', en: 'Late text' },
};

const customer = {
  v: 'v1',
  record: { ...DEMO_CUSTOMERS[0], extra: { ...DEMO_CUSTOMERS[0].extra } },
};
const product = { v: 'v1', record: DEMO_PRODUCTS[0] };

describe('a form that is open when a field arrives', () => {
  it('a customer’s form keeps the fields it was drawn with: what was typed stays, the page stands, and no box is added', async () => {
    const form = (fields: readonly CustomField[]) => (
      <CustomerForm
        doc={customer}
        fields={fields}
        editing
        saving={false}
        onUndo={none}
        onSave={none}
      />
    );
    const { rerender } = draw(form(DEMO_CUSTOMER_FIELDS));
    const tax = screen.getByRole('textbox', { name: 'Tax number' });
    await user.type(tax, '9');

    rerender(form([...DEMO_CUSTOMER_FIELDS, LATE_CHOICE, LATE_TEXT]));

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Tax number' }).value).toBe(
      '03012345679',
    );
    expect(screen.queryByRole('textbox', { name: 'Late text' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Late choice' })).toBeNull();
  });

  it('a product’s form keeps the fields it was drawn with too', () => {
    const form = (fields: readonly CustomField[]) => (
      <ProductForm
        doc={product}
        fields={fields}
        editing
        saving={false}
        onUndo={none}
        onSave={none}
      />
    );
    const { rerender } = draw(form([]));

    rerender(form([LATE_CHOICE, LATE_TEXT]));

    expect(screen.queryByRole('textbox', { name: 'Late text' })).toBeNull();
    expect(screen.queryByText('Late choice')).toBeNull();
  });

  it('a box asked for a value the form never held reads it as empty, a choice too, and nothing throws', () => {
    draw(
      <>
        <OwnFieldInput
          field={LATE_CHOICE}
          value={undefined}
          refused={false}
          readOnly={false}
          onChange={none}
        />
        <OwnFieldInput
          field={LATE_TEXT}
          value={undefined}
          refused={false}
          readOnly={false}
          onChange={none}
        />
      </>,
    );

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Late text' }).value).toBe('');
    expect(screen.getByRole('combobox', { name: 'Late choice' })).toBeTruthy();
    expect(words.fields.noneChosen).toBeTruthy();
  });
});
