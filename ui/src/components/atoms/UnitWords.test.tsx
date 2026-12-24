import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { ROLES } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { HeadParts, UnitWords } from './UnitWords';

describe('UnitWords', () => {
  it('draws the department in its colour at the emphasis weight, then " · " and the position, each word its own element', () => {
    draw(<UnitWords department="Kho" slot={3} position="Thủ kho" />);

    const department = screen.getByText('Kho');
    expect(department.getAttribute('style')).toContain('color: var(--credo-dept-3)');
    expect(screen.getByText('Thủ kho').getAttribute('style')).toBeNull();
    expect(department.parentElement!.parentElement!.textContent).toBe('Kho · Thủ kho');
    expect(screen.queryByText(DICTIONARIES.vi.staff.noPosition)).toBeNull();
  });

  it('says the department and the position as two words to a reader of the screen: the row’s description is "Kho Thủ kho"', () => {
    draw(
      <button type="button" aria-describedby="line">
        <span id="line">
          <UnitWords department="Kho" slot={3} position="Thủ kho" />
        </span>
      </button>,
    );

    expect(screen.getByRole('button', { description: 'Kho Thủ kho' })).toBeTruthy();
  });

  it('draws the position, the separator and a locked person’s department in the secondary text’s grey, wherever the line stands', () => {
    draw(
      <p style={{ color: 'black' }}>
        <UnitWords department="Kho" slot={3} position="Thủ kho" locked />
      </p>,
    );

    const department = screen.getByText('Kho');
    expect(department.getAttribute('style')).toBeNull();
    // The grey is the unit's own, so the line around it (a table cell's near-black) does not decide it.
    expect(department.parentElement!.parentElement!.style.color).toBe(ROLES['text-muted']);
  });

  it('a department with no slot is in the line’s grey too', () => {
    draw(<UnitWords department="Kho" position={null} />);

    expect(screen.getByText('Kho').getAttribute('style')).toBeNull();
  });

  it('a missing department is the app’s words, plain, never italic, and the position follows where it is set', () => {
    draw(<UnitWords department={null} position="Thủ kho" />, 'vi');

    const none = screen.getByText(DICTIONARIES.vi.staff.noDepartment);
    expect(none.textContent).toBe(DICTIONARIES.vi.staff.noDepartment);
    expect(none.closest('em, i')).toBeNull();
    expect(none.parentElement!.parentElement!.textContent).toBe(
      `${DICTIONARIES.vi.staff.noDepartment} · Thủ kho`,
    );
  });

  it('with the words for none hidden (a company holding no department) draws the position alone, the code alone, or nothing', () => {
    const { rerender } = draw(<UnitWords department={null} position="Thủ kho" noneHidden />, 'vi');
    expect(screen.queryByText(DICTIONARIES.vi.staff.noDepartment)).toBeNull();
    expect(screen.getByText('Thủ kho').parentElement!.textContent?.trim()).toBe('Thủ kho');
    rerender(<UnitWords department={null} position={null} noneHidden before="TUAN" />);
    expect(screen.getByText('TUAN').textContent).toBe('TUAN');
    expect(document.body.textContent).not.toContain('·');
    rerender(<UnitWords department={null} position={null} noneHidden />);
    expect(document.body.textContent).not.toContain('Thủ kho');
    expect(document.body.textContent).not.toContain('TUAN');
  });

  it('keeps the position one piece the line breaks before and the separator at the department’s end', () => {
    draw(<UnitWords department="Kho" slot={1} position="Nhân viên" />, 'vi');

    // The separator is read by no screen reader, and stands in the line after the department, before the position.
    const separator = screen.getByText('·', { exact: false });
    expect(separator.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('Nhân viên').textContent).toBe('Nhân viên');
    expect(screen.getByText('Kho').parentElement!.parentElement!.textContent).toBe(
      'Kho · Nhân viên',
    );
  });

  it('keeps the separator with the app’s words for no department, in one block, so it never starts a line', () => {
    draw(<UnitWords department={null} position="Thủ kho" />, 'vi');

    const none = screen.getByText(DICTIONARIES.vi.staff.noDepartment);
    const separator = screen.getByText('·', { exact: false });
    expect(separator.parentElement).toBe(none.parentElement);
    expect(none.parentElement!.textContent).toBe('Chưa có phòng ban ·');
  });

  it('a missing position draws nothing: no separator and no placeholder', () => {
    draw(<UnitWords department="Kho" slot={1} position={null} />, 'vi');

    expect(screen.getByText('Kho').parentElement!.textContent).toBe('Kho');
    expect(screen.queryByText(DICTIONARIES.vi.staff.noPosition)).toBeNull();
  });
});

describe('UnitWords, with words before it', () => {
  it('puts the plain words first, then " · " and the unit; with no words, the unit alone', () => {
    draw(<UnitWords before="Hùng T. · EMP-0002" department="Kho" slot={3} position="Thủ kho" />);
    const department = screen.getByText('Kho');
    expect(department.getAttribute('style')).toContain('var(--credo-dept-3)');
    expect(department.parentElement!.parentElement!.parentElement!.textContent).toBe(
      'Hùng T. · EMP-0002\u00a0· Kho · Thủ kho',
    );
  });
});

describe('HeadParts', () => {
  it('draws each word whole with its " · ", the last with none', () => {
    draw(
      <p data-testid="line">
        <HeadParts parts={['EMP-0002', '0903-111-001']} />
      </p>,
    );

    expect(screen.getByTestId('line').textContent).toBe('EMP-0002\u00a0· 0903-111-001');
    expect(screen.getByText('0903-111-001').textContent).toBe('0903-111-001');
  });
});
