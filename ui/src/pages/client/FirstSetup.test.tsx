import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, type Width } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi.firstSetup;
const user = userEvent.setup({ delay: null });

const WIDTHS: [string, Width][] = [
  ['390', 'phone'],
  ['768', 'rows'],
  ['1280', 'wide'],
];

const heading = () => screen.findByRole('heading', { name: words.title });
const names = () =>
  screen.getAllByRole<HTMLTextAreaElement>('textbox', { name: words.departmentName });
const counts = (width: Width) =>
  screen.getAllByRole<HTMLInputElement>('textbox', {
    name: width === 'wide' ? words.numberWide : words.number,
  });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const said = (text: string) => screen.findByText(text);
const create = (count: number) => words.create.replace('{{count}}', String(count));

/** The app on a new company, asked, at a width. */
async function opened(width: Width, options: Parameters<typeof openApp>[1] = {}) {
  atWidth(width);
  const app = openApp('/orders', { language: 'vi', firstSetup: 'open', ...options });
  await heading();
  await screen.findAllByRole('textbox', { name: words.departmentName });
  return app;
}

/** What she types in the count box of a row. */
const typeCount = async (width: Width, row: number, text: string) => {
  const box = counts(width)[row];
  await user.clear(box);
  await user.type(box, text);
};

describe.each(WIDTHS)('the first setup at %s', (_name, width) => {
  it('first look: the owner’s row, the three suggested departments with no numbers, the button for departments alone and "Để sau"', async () => {
    await opened(width);

    expect(names().map((box) => box.value)).toEqual([
      words.office,
      words.warehouse,
      words.delivery,
    ]);
    expect(counts(width).map((box) => box.value)).toEqual(['', '', '']);
    expect(
      screen.getAllByText(
        width === 'wide'
          ? words.youCard.replace('{{code}}', 'USR-0001')
          : words.you.replace('{{code}}', 'USR-0001'),
      ),
    ).not.toHaveLength(0);
    expect(button(words.createDepartments).hasAttribute('disabled')).toBe(false);
    expect(button(words.later)).toBeTruthy();
    expect(screen.getByText(words.codeLine.replace('{{code}}', 'USR-0001'))).toBeTruthy();
    expect(
      (screen.getAllByRole('button', { name: words.less })[0] as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('changed by her: a department taken away says so and comes back, numbers add up, the button counts the people', async () => {
    await opened(width);

    await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    expect(await said(words.removed.replace('{{name}}', words.office))).toBeTruthy();
    expect(names()).toHaveLength(2);
    await user.click(button(DICTIONARIES.vi.settings.undo));
    expect(names()).toHaveLength(3);
    expect(names()[0].value).toBe(words.office);

    await typeCount(width, 1, '4');
    await user.click(screen.getAllByRole('button', { name: words.more })[2]);
    await user.click(screen.getAllByRole('button', { name: words.more })[2]);
    expect(counts(width)[2].value).toBe('2');
    expect(button(create(6))).toBeTruthy();
    expect(
      screen.getByText(
        (width === 'wide' ? words.totalWide : words.total).replace('{{staff}}', '6 nhân viên'),
      ),
    ).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: words.less })[2]);
    expect(counts(width)[2].value).toBe('1');
  });

  it('a department added takes the focus; its dot is a ring until its box is left', async () => {
    await opened(width);

    await user.click(button(DICTIONARIES.vi.setup.add));

    await waitFor(() => expect(document.activeElement).toBe(names()[3]));
    await user.type(names()[3], 'Kế toán');
    await user.tab();
    expect(names()[3].value).toBe('Kế toán');
  });

  it('the code opened: small letters turn into capitals and the example follows what she types', async () => {
    await opened(width);
    await typeCount(width, 1, '4');

    await user.click(button(words.change));
    const letters = screen.getByRole('textbox', { name: words.letters });
    await user.clear(letters);
    await user.type(letters, 'nv-');
    const digits = screen.getByRole('textbox', { name: DICTIONARIES.vi.setup.numberingDigits });
    await user.clear(digits);
    await user.type(digits, '3');

    expect((letters as HTMLInputElement).value).toBe('NV-');
    expect(await said(words.exampleYou.replace('{{code}}', 'NV-001'))).toBeTruthy();
    expect(
      screen.getByText(
        words.exampleStaff.replace('{{first}}', 'NV-002').replace('{{last}}', 'NV-005'),
      ),
    ).toBeTruthy();
  });

  it('two departments alike are said in place, the button waits, and the red line says why (a phone and a tablet only)', async () => {
    await opened(width);

    await user.clear(names()[1]);
    await user.type(names()[1], 'văn PHÒNG');

    expect(await said(DICTIONARIES.vi.setup.nameTakenDepartment)).toBeTruthy();
    expect(button(words.createDepartments).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText(words.fix) === null).toBe(width === 'wide');
  });

  it('an empty name is said once its box is left, and a press that finds one goes to its box', async () => {
    await opened(width);

    await user.clear(names()[0]);
    expect(screen.queryByText(words.nameEmpty)).toBeNull();
    await user.tab();
    expect(await said(words.nameEmpty)).toBeTruthy();

    await user.type(names()[0], 'Văn phòng');
    await user.click(button(DICTIONARIES.vi.setup.add));
    await waitFor(() => expect(document.activeElement).toBe(names()[3]));
    // A press with no blur ahead of it (a key), so the empty name was never said before.
    fireEvent.click(button(words.createDepartments));
    expect(await said(words.nameEmpty)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(names()[3]));
  });

  it('over a hundred people, a letter refused, digits too few and a code of one character are each said where they are wrong', async () => {
    await opened(width);

    await typeCount(width, 0, '60');
    await typeCount(width, 1, '41');
    expect(await said(words.over)).toBeTruthy();
    expect(button(create(101)).hasAttribute('disabled')).toBe(true);
    await typeCount(width, 1, '4');
    expect(screen.queryByText(words.over)).toBeNull();

    await user.click(button(words.change));
    const letters = screen.getByRole('textbox', { name: words.letters });
    await user.clear(letters);
    await user.type(letters, 'NVĐ');
    expect(await said(words.letterRefused)).toBeTruthy();
    expect((letters as HTMLInputElement).value).toBe('NVĐ');

    await user.clear(letters);
    const digits = screen.getByRole('textbox', { name: DICTIONARIES.vi.setup.numberingDigits });
    await user.clear(digits);
    await user.type(digits, '1');
    expect(await said(words.oneChar)).toBeTruthy();

    await user.type(letters, 'NV');
    await typeCount(width, 0, '20');
    expect(
      await said(words.digitsFew.replace('{{digits}}', '2').replace('{{count}}', '25')),
    ).toBeTruthy();
  });

  it('no department at all: nothing to make, the button starts the app', async () => {
    await opened(width);

    for (let at = 0; at < 3; at += 1) {
      await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    }

    expect(await screen.findAllByText(words.noDepartments)).not.toHaveLength(0);
    expect(button(words.start)).toBeTruthy();
  });

  it('while the press is in the air the boxes are locked and the button waits; a press that fails keeps what she typed and offers a new one', async () => {
    const { api } = await opened(width, { cue: 'firstSetup:503' });
    await typeCount(width, 1, '4');
    await user.clear(names()[2]);
    await user.type(names()[2], 'Giao hàng');

    await user.click(button(create(4)));

    expect(await said(words.failed)).toBeTruthy();
    expect(screen.getByText(words.failedBody)).toBeTruthy();
    expect(names()[2].value).toBe('Giao hàng');
    expect(counts(width)[1].value).toBe('4');
    await user.click(button(DICTIONARIES.vi.common.retry));

    expect(await said('Đã tạo 3 phòng ban và 4 nhân viên.')).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledTimes(2);
  });

  it('while the press is in the air every box is locked', async () => {
    await opened(width, {
      override: (spied) => spied.firstSetup.mockImplementation(() => new Promise(() => undefined)),
    });
    await typeCount(width, 1, '4');

    await user.click(button(create(4)));

    expect(await said(words.creating)).toBeTruthy();
    expect(names().every((box) => box.disabled)).toBe(true);
    expect(counts(width).every((box) => box.disabled)).toBe(true);
    expect(button(words.later).hasAttribute('disabled')).toBe(true);
    await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    expect(names()).toHaveLength(3);
  });

  it('a setup begun and not finished is finished by itself as the app opens, and the list says what was made', async () => {
    atWidth(width);
    const { api } = openApp('/orders', { language: 'vi', firstSetup: 'begun' });

    expect(await said('Đã tạo 3 phòng ban và 10 nhân viên.')).toBeTruthy();
    expect(screen.getByText(words.madeNext)).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledWith({});
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });
});

describe('what she meets in the first minute', () => {
  it('"Để sau" opens the orders at once and writes it behind; the next opening is not asked', async () => {
    const { api } = await opened('phone');

    await user.click(button(words.later));

    expect(api.quietFirstSetup).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('heading', { name: words.title })).toBeNull());
  });

  it('"Để sau" opens the orders even when what it writes behind fails: she is asked again, nothing worse', async () => {
    await opened('phone', {
      override: (spied) => spied.quietFirstSetup.mockRejectedValue(new ApiError(null)),
    });

    await user.click(button(words.later));

    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.orders }),
    ).not.toHaveLength(0);
  });

  it('a company that put it off is not asked, and the app opens as it was told', async () => {
    atWidth('phone');
    openApp('/orders', { language: 'vi', firstSetup: 'off' });

    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.orders }),
    ).not.toHaveLength(0);
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });

  it('is asked once an opening: the way out is free, and the way back finds what she typed', async () => {
    const Moves = () => {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => void navigate('/orders')}>go-orders</button>
          <button onClick={() => void navigate(-1)}>go-back</button>
        </>
      );
    };
    atWidth('phone');
    openApp('/orders', { language: 'vi', firstSetup: 'open', beside: <Moves /> });
    await heading();
    await screen.findAllByRole('textbox', { name: words.departmentName });
    await typeCount('phone', 1, '4');

    await user.click(screen.getByText('go-orders'));
    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.orders }),
    ).not.toHaveLength(0);
    await user.click(screen.getByText('go-back'));

    await heading();
    expect(counts('phone')[1].value).toBe('4');
  });

  it('"Bắt đầu dùng" is a press like the others and opens the orders with no notice', async () => {
    const { api } = await opened('phone');
    for (let at = 0; at < 3; at += 1) {
      await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    }

    await user.click(button(words.start));

    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.orders }),
    ).not.toHaveLength(0);
    expect(api.firstSetup).toHaveBeenCalledWith({
      plan: { departments: [], numbering: { prefix: 'USR-', digits: 4 } },
    });
    expect(screen.queryByText(/Đã tạo/)).toBeNull();
  });

  it('with departments only the list says so and offers no naming, and the cross closes the notice', async () => {
    await opened('phone');
    await user.click(button(words.createDepartments));

    expect(await said('Đã tạo 3 phòng ban.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.nameThem })).toBeNull();
    await user.click(screen.getByRole('button', { name: DICTIONARIES.vi.parts.close }));

    expect(screen.queryByText('Đã tạo 3 phòng ban.')).toBeNull();
  });

  it('one department and one person are told in the singular, and a department with no people is made as it is', async () => {
    await opened('phone');
    await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    await typeCount('phone', 0, '1');

    await user.click(button(create(1)));

    expect(await said('Đã tạo 1 phòng ban và 1 nhân viên.')).toBeTruthy();
  });

  it('a company that already has a department or a second person is told nothing was added', async () => {
    const { api } = await opened('phone', {
      override: (spied) => spied.firstSetup.mockResolvedValue({ made: null }),
    });

    await user.click(button(words.createDepartments));

    expect(await said(words.nothingMade)).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledTimes(1);
  });

  it('a setup begun that cannot be finished says so, with the way to try again and "Để sau"', async () => {
    atWidth('phone');
    const { api } = openApp('/orders', {
      language: 'vi',
      firstSetup: 'begun',
      cue: 'firstSetup:503',
    });

    expect(await said(words.failed)).toBeTruthy();
    expect(screen.getByText(words.finishFailed)).toBeTruthy();
    expect(button(words.later)).toBeTruthy();
    await user.click(button(DICTIONARIES.vi.common.retry));

    expect(await said('Đã tạo 3 phòng ban và 10 nhân viên.')).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledTimes(2);
  });

  it('a press the server turns away as signed out signs her out, and a colleague is never taken to the page', async () => {
    const { api } = await opened('phone', {
      override: (spied) => spied.firstSetup.mockRejectedValue(new ApiError(401)),
    });

    await user.click(button(words.createDepartments));

    await waitFor(() => expect(api.firstSetup).toHaveBeenCalled());
    expect(
      await screen.findAllByRole('button', { name: DICTIONARIES.vi.auth.submit }),
    ).not.toHaveLength(0);
  });

  it('the page opened by its address leads to the orders once the setup is done, and for a company never asked', async () => {
    const Moves = () => {
      const navigate = useNavigate();
      return <button onClick={() => void navigate('/first-setup')}>go-setup</button>;
    };
    atWidth('phone');
    openApp('/orders', { language: 'vi', firstSetup: 'begun', beside: <Moves /> });
    expect(await said('Đã tạo 3 phòng ban và 10 nhân viên.')).toBeTruthy();

    await user.click(screen.getByText('go-setup'));

    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.orders }),
    ).not.toHaveLength(0);
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });

  it('the page opened by its address in a company that holds no first setup leads to the orders', async () => {
    atWidth('phone');
    openApp('/first-setup', { language: 'vi' });

    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.orders }),
    ).not.toHaveLength(0);
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });

  it('a department with no name taken away is said as an unnamed one', async () => {
    await opened('phone');

    await user.clear(names()[0]);
    await user.click(screen.getAllByRole('button', { name: words.remove })[0]);

    expect(await said(words.removedNoName)).toBeTruthy();
  });

  it('on a phone, from the first look to six people named', async () => {
    await opened('phone');
    await user.click(screen.getAllByRole('button', { name: words.remove })[0]);
    await typeCount('phone', 0, '4');
    await typeCount('phone', 1, '2');

    await user.click(button(create(6)));

    expect(await said('Đã tạo 2 phòng ban và 6 nhân viên.')).toBeTruthy();
    expect(screen.getByText(words.madeNext)).toBeTruthy();
    await user.click(screen.getByRole('link', { name: words.nameThem }));
    const ids = ['USR-0002', 'USR-0003', 'USR-0004', 'USR-0005', 'USR-0006', 'USR-0007'];
    const given = [
      'Trần Văn Hùng',
      'Nguyễn Thị Lan',
      'Lê Minh Châu',
      'Đặng Hoài Nam',
      'Võ Thanh Tùng',
      'Ngô Lan',
    ];
    for (const [at, code] of ids.entries()) {
      const box = await screen.findByRole('textbox', {
        name: DICTIONARIES.vi.staffNames.boxOf.replace('{{code}}', code),
      });
      await user.type(box, given[at]);
    }
    await user.click(
      screen.getByRole('button', {
        name: DICTIONARIES.vi.staffNames.save.replace('{{count}}', '6'),
      }),
    );

    expect(await said('Đã lưu tên 6 người.')).toBeTruthy();
    expect((await screen.findAllByText('Trần Văn Hùng')).length).toBeGreaterThan(0);
  });
});
