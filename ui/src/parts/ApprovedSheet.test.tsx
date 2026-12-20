import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { ApprovedSheet } from './ApprovedSheet';

const words = DICTIONARIES.en;
const company = {
  name: 'Sơn Hà Vật Liệu',
  code: 'son-ha',
  contactName: 'Lê Minh Châu',
  contactPhone: '0903555012',
};
const MADE = 'k7@Qm4xT!p2W';

describe('ApprovedSheet', () => {
  it('names the company, says what to send her, and holds the link, her phone and the password, each with its own copy', () => {
    draw(<ApprovedSheet company={company} password={MADE} onDone={vi.fn()} />);

    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText(`Approved ${company.name}`)).toBeTruthy();
    expect(within(sheet).getByText(company.code)).toBeTruthy();
    expect(
      within(sheet).getByText(
        words.operator.approvedIntro.replace('{{contactName}}', company.contactName),
      ),
    ).toBeTruthy();
    expect(within(sheet).getByLabelText<HTMLInputElement>(words.operator.link).value).toBe(
      `${window.location.origin}/login?client-code=son-ha`,
    );
    expect(within(sheet).getByLabelText<HTMLInputElement>(words.operator.ownerPhone).value).toBe(
      '0903-555-012',
    );
    expect(within(sheet).getByLabelText<HTMLInputElement>(words.operator.firstPassword).value).toBe(
      MADE,
    );
    expect(
      within(sheet).getAllByRole('button', { name: new RegExp(words.operator.copy) }),
    ).toHaveLength(3);
  });

  it('leaves the password row out where the BFF made none', () => {
    draw(<ApprovedSheet company={company} password={null} onDone={vi.fn()} />);

    expect(screen.queryByLabelText(words.operator.firstPassword)).toBeNull();
    expect(screen.getAllByRole('button', { name: new RegExp(words.operator.copy) })).toHaveLength(
      2,
    );
  });

  it('closes by "Done"', async () => {
    const onDone = vi.fn();
    draw(<ApprovedSheet company={company} password={MADE} onDone={onDone} />);

    await userEvent.click(screen.getByRole('button', { name: words.parts.done }));

    expect(onDone).toHaveBeenCalledOnce();
  });
});
