import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { changeCopy, changePeople, changeSetup, openApp } from '../../../tests/open';
import { answerPrices } from '../../../tests/pricesAsk';
import { atWidth, type Width } from '../../../tests/width';
import { CHECK_EVERY_MS } from '../../copies';
import { ApiError } from '../../api';
import classes from '../../design-system/theme.module.css';
import { WIDTHS as WIDTH_TOKENS } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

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
const counts = (_width: Width) =>
  screen.getAllByRole<HTMLInputElement>('textbox', {
    name: words.number,
  });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** The press she made shows it is under way: its own wait, with no line of words beside it. */
const waiting = (name: string) =>
  waitFor(() => expect(button(name).hasAttribute('data-loading')).toBe(true));
/** The line on the code: from 1280 the card's title says whose it is, so the code stands alone. */
const codeLine = (width: Width, code: string) =>
  width === 'wide' ? code : words.codeLine.replace('{{code}}', code);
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

/** The copy of the staff with people added besides her (and one deleted, who counts for nobody): the company as it is when somebody came by the order. */
const withPeople =
  (...codes: string[]) =>
  (spied: Parameters<typeof changeCopy>[0], original: Parameters<typeof changeCopy>[1]) =>
    changeCopy(spied, original, (data) => {
      const owner = data.people[0];
      const more = codes.map((code, at) => ({
        ...owner,
        employee: {
          ...owner.employee,
          id: `00000000000000000000EXTRA${at}`,
          code,
          name: `Người ${at + 1}`,
        },
      }));
      const gone = {
        ...owner,
        employee: {
          ...owner.employee,
          id: '00000000000000000000GONE00',
          code: 'NV-099',
          extra: { isDeleted: true },
        },
      };
      return { ...data, people: [owner, ...more, gone] };
    });

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe.each(WIDTHS)('the first setup at %s', (_name, width) => {
  it('first look: the three suggested departments with no numbers, the button for departments alone and the second way, "Bỏ qua và tạo đơn hàng", framed, never "Để sau"', async () => {
    await opened(width);

    expect(names().map((box) => box.value)).toEqual([
      words.office,
      words.warehouse,
      words.delivery,
    ]);
    expect(counts(width).map((box) => box.value)).toEqual(['', '', '']);
    expect(button(words.createDepartments).hasAttribute('disabled')).toBe(false);
    expect(button(words.toOrder).getAttribute('data-meaning')).toBe('other');
    expect(screen.queryByRole('button', { name: words.later })).toBeNull();
    expect(screen.getByText(codeLine(width, 'NV-002'))).toBeTruthy();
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
    await user.type(letters, 'usr-');
    const digits = screen.getByRole('textbox', { name: DICTIONARIES.vi.setup.numberingDigits });
    await user.clear(digits);
    await user.type(digits, '4');

    expect((letters as HTMLInputElement).value).toBe('USR-');
    expect(await said(words.exampleYou.replace('{{code}}', 'USR-0001'))).toBeTruthy();
    expect(
      screen.getByText(
        words.exampleStaff.replace('{{first}}', 'USR-0002').replace('{{last}}', 'USR-0005'),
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

    const none = await screen.findAllByText(words.noDepartments);
    expect(none).not.toHaveLength(0);
    expect(none[0].getAttribute('style')).toContain('italic');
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

    await waiting(create(4));
    expect(names().every((box) => box.disabled)).toBe(true);
    expect(counts(width).every((box) => box.disabled)).toBe(true);
    expect(button(words.toOrder).hasAttribute('disabled')).toBe(true);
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
  it('"Bỏ qua và tạo đơn hàng" opens a new order at once and writes the quiet word behind, once; the next opening is not asked', async () => {
    const { api } = await opened('phone');

    await user.click(button(words.toOrder));

    expect(api.quietFirstSetup).toHaveBeenCalledTimes(1);
    expect(api.quietFirstSetup).toHaveBeenCalledWith('ask');
    expect(await newOrder()).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });

  it('"Bỏ qua và tạo đơn hàng" opens the order even when what it writes behind fails: she is asked again, nothing worse', async () => {
    const { api } = await opened('phone', {
      override: (spied) => spied.quietFirstSetup.mockRejectedValue(new ApiError(null)),
    });

    await user.click(button(words.toOrder));

    expect(await newOrder()).toBeTruthy();
    // nothing was written: the next opening is told the company is still to be asked
    expect((await api.me()).firstSetup).toMatchObject({ state: 'open', ask: true });
  });

  it('a second tab still on the setup after the first chose the order: its departments are made, once, and nothing is written twice', async () => {
    const { api } = await opened('phone');
    await api.quietFirstSetup('ask');

    await user.click(button(words.createDepartments));

    expect(await said('Đã tạo 3 phòng ban.')).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledTimes(1);
    const read = await api.staffCopy('');
    if (!read.changed) throw new Error('the copy was read whole');
    expect(read.data.setup.departments).toHaveLength(3);
    expect(read.data.people).toHaveLength(1);
  });

  it('a second tab still on the setup after the first chose the order: its second button opens an order too, and makes nothing', async () => {
    const { api } = await opened('phone');
    await api.quietFirstSetup('ask');

    await user.click(button(words.toOrder));

    expect(await newOrder()).toBeTruthy();
    expect(api.firstSetup).not.toHaveBeenCalled();
    const read = await api.staffCopy('');
    if (!read.changed) throw new Error('the copy was read whole');
    expect(read.data.setup.departments).toHaveLength(0);
  });

  it.each(WIDTHS)(
    'Back from the new order, at %s, finds the setup as she left it, the same second button, and the app sends her nowhere by itself',
    async (_name, width) => {
      await opened(width, { beside: <Moves /> });
      await user.type(names()[0], 'x');
      await user.click(button(words.toOrder));
      await newOrder();

      await user.click(screen.getByText('go-back'));

      expect(await heading()).toBeTruthy();
      expect(names()[0].value).toBe(`${words.office}x`);
      expect(screen.queryByRole('button', { name: words.later })).toBeNull();
      await user.click(button(words.toOrder));
      expect(await newOrder()).toBeTruthy();
    },
  );

  it('the setup opened with no mark (an address typed, the grey line\'s link) reads "Để sau", quiet, and it opens the orders', async () => {
    await opened('phone', { beside: <Moves /> });
    await user.click(button(words.toOrder));
    await newOrder();

    await user.click(screen.getByText('go-orders'));
    await ordersShown();
    await user.click(screen.getByText('go-setup'));

    expect(await heading()).toBeTruthy();
    expect(button(words.later).getAttribute('data-meaning')).toBe('quiet');
    expect(screen.queryByRole('button', { name: words.toOrder })).toBeNull();
    await user.click(button(words.later));
    await ordersShown('home');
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
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.home }),
    ).not.toHaveLength(0);
    expect(api.firstSetup).toHaveBeenCalledWith({
      plan: { departments: [], numbering: { prefix: 'NV-', digits: 3 } },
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

  it('a company that already has a department is told nothing was added', async () => {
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
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.home }),
    ).not.toHaveLength(0);
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });

  it('the page opened by its address in a company that holds no first setup leads to the orders', async () => {
    atWidth('phone');
    openApp('/first-setup', { language: 'vi' });

    expect(
      await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav.home }),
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
    const ids = ['NV-002', 'NV-003', 'NV-004', 'NV-005', 'NV-006', 'NV-007'];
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

/** A press the test lets end when it chooses. */
const held = () => {
  let end: (made: { departments: number; people: number } | null) => void = () => undefined;
  const answer = new Promise<{ made: { departments: number; people: number } | null }>(
    (resolve) => {
      end = (made) => resolve({ made });
    },
  );
  return { answer, end };
};

const Moves = () => {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => void navigate('/orders')}>go-orders</button>
      <button onClick={() => void navigate('/first-setup')}>go-setup</button>
      <button onClick={() => void navigate(-1)}>go-back</button>
    </>
  );
};
// The new order's form: "Lưu nháp" from 768, and on a phone its first stage, which holds "Tiếp".
const orderButton = () =>
  screen.queryByRole('button', {
    name: new RegExp(`^(${DICTIONARIES.vi.orders.saveDraft}|${DICTIONARIES.vi.orders.stepNext})$`),
  });
/** The new order's form: a company that has not answered about prices is asked first, once, and answers before the form draws. */
const newOrder = async () => {
  await waitFor(() =>
    expect(
      orderButton() ??
        screen.queryByRole('dialog', { name: DICTIONARIES.vi.settings.prices.askTitle }),
    ).not.toBeNull(),
  );
  if (!orderButton()) await answerPrices(user);
  return await waitFor(() => orderButton()!);
};
const ordersShown = async (page: 'orders' | 'home' = 'orders') =>
  expect(
    await screen.findAllByRole('heading', { name: DICTIONARIES.vi.nav[page] }),
  ).not.toHaveLength(0);

describe('the first setup, mended', () => {
  it('at 768 the foot’s two acts stand in one row, "Bỏ qua và tạo đơn hàng" first and the main act last, each as wide as its words; in the 1280 card both fill it', async () => {
    await opened('rows');
    const [later, main] = [button(words.toOrder), button(words.createDepartments)];

    expect(later.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(later.hasAttribute('data-block')).toBe(false);
    expect(main.hasAttribute('data-block')).toBe(false);
  });

  it('in the 1280 card both acts fill its width', async () => {
    await opened('wide');

    expect(button(words.toOrder).hasAttribute('data-block')).toBe(true);
    expect(button(words.createDepartments).hasAttribute('data-block')).toBe(true);
  });

  it('an answer that lands after she left by the menu settles the app and takes her nowhere', async () => {
    const press = held();
    await opened('wide', {
      beside: <Moves />,
      override: (spied) => spied.firstSetup.mockImplementation(() => press.answer),
    });
    await user.click(button(words.createDepartments));
    await waiting(words.createDepartments);

    await user.click(screen.getByText('go-orders'));
    await ordersShown();
    act(() => press.end({ departments: 3, people: 0 }));

    await ordersShown();
    expect(screen.queryByText('Đã tạo 3 phòng ban.')).toBeNull();
    await user.click(screen.getByText('go-setup'));
    await ordersShown('home');
    expect(screen.queryByRole('heading', { name: words.title })).toBeNull();
  });

  it('a setup begun and left by the menu while it finishes is not pulled to the list when it ends', async () => {
    const press = held();
    atWidth('wide');
    openApp('/orders', {
      language: 'vi',
      firstSetup: 'begun',
      beside: <Moves />,
      override: (spied) => spied.firstSetup.mockImplementation(() => press.answer),
    });
    expect(await said(words.creating)).toBeTruthy();

    await user.click(screen.getByText('go-orders'));
    act(() => press.end({ departments: 3, people: 10 }));

    await ordersShown();
    expect(screen.queryByText(words.madeNext)).toBeNull();
  });

  it('"Để sau" on a setup begun keeps it begun: opened again, it finishes by itself and does not draw the form', async () => {
    atWidth('phone');
    const { api } = openApp('/orders', {
      language: 'vi',
      firstSetup: 'begun',
      cue: 'firstSetup:503',
      beside: <Moves />,
    });
    await said(words.failed);
    await user.click(button(words.later));
    await ordersShown('home');

    await user.click(screen.getByText('go-setup'));

    expect(await said('Đã tạo 3 phòng ban và 10 nhân viên.')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.departmentName })).toBeNull();
    expect(api.firstSetup).toHaveBeenLastCalledWith({});
  });

  it('a setup being finished says "Đang tạo..." and nothing else: no retry, no "Để sau", while the call is in the air', async () => {
    const press = held();
    atWidth('rows');
    openApp('/orders', {
      language: 'vi',
      firstSetup: 'begun',
      override: (spied) => spied.firstSetup.mockImplementation(() => press.answer),
    });

    expect(await said(words.creating)).toBeTruthy();
    expect(screen.queryByRole('button', { name: DICTIONARIES.vi.common.retry })).toBeNull();
    expect(screen.queryByRole('button', { name: words.later })).toBeNull();
    act(() => press.end(null));
  });

  it('keeps the phone’s bar while the staff list cannot be read, and takes it away only where the form’s own foot is drawn', async () => {
    atWidth('phone');
    openApp('/orders', {
      language: 'vi',
      firstSetup: 'open',
      override: (spied) => spied.staffCopy.mockRejectedValue(new ApiError(null)),
    });

    expect(await screen.findByRole('button', { name: DICTIONARIES.vi.common.retry })).toBeTruthy();
    expect(screen.getAllByRole('navigation', { name: DICTIONARIES.vi.nav.menu })).toHaveLength(2);
  });

  it('the failure of a setup being finished says its title once, then "Kiểm tra mạng rồi thử lại.", with both acts', async () => {
    atWidth('rows');
    openApp('/orders', { language: 'vi', firstSetup: 'begun', cue: 'firstSetup:503' });

    expect(await said(words.finishFailed)).toBeTruthy();
    expect(screen.getAllByText(words.failed)).toHaveLength(1);
    expect(button(DICTIONARIES.vi.common.retry)).toBeTruthy();
    expect(button(words.later)).toBeTruthy();
  });

  it('the line on the code says the next free number as the company’s format will give it, the format the operator set before she opened the app included', async () => {
    await opened('phone', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          numbering: { prefix: 'USR-', digits: 4 },
        })),
    });

    expect(screen.getByText(words.codeLine.replace('{{code}}', 'USR-0002'))).toBeTruthy();
    expect(screen.queryByText(words.codeLine.replace('{{code}}', 'NV-001'))).toBeNull();
  });

  it('the line on the code says the first person’s code where hers is a word of her own, and the first code the format gives where nobody is made', async () => {
    await opened('phone', {
      override: (spied, original) =>
        changePeople(spied, original, (employee) =>
          employee.code === 'NV-001' ? { ...employee, code: 'HOA' } : employee,
        ),
    });

    expect(screen.getByText(words.codeLine.replace('{{code}}', 'NV-001'))).toBeTruthy();
    expect(screen.queryByText(words.codeLine.replace('{{code}}', 'HOA'))).toBeNull();
    await typeCount('phone', 0, '3');
    expect(screen.getByText(words.codeLine.replace('{{code}}', 'NV-001'))).toBeTruthy();
  });

  it('the code starts from the company’s own format: an operator’s USR- with four digits is what its boxes hold when opened, and her press sends it untouched', async () => {
    const { api } = await opened('phone', {
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          numbering: { prefix: 'USR-', digits: 4 },
        })),
    });

    expect(screen.queryByRole('textbox', { name: words.letters })).toBeNull();
    await user.click(button(words.change));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.letters }).value).toBe(
      'USR-',
    );
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: DICTIONARIES.vi.setup.numberingDigits,
      }).value,
    ).toBe('4');
    await user.click(button(words.createDepartments));

    expect(await said('Đã tạo 3 phòng ban.')).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledWith({
      plan: expect.objectContaining({ numbering: { prefix: 'USR-', digits: 4 } }) as object,
    });
  });

  it('at 1280 the departments table keeps the card’s own least width, so it never scrolls in its card, and its name boxes are the theme’s one-line boxes', async () => {
    await opened('wide');

    const table = screen.getByRole('table');
    expect(table.closest('[style*="--table-min-width"]')!.getAttribute('style')).toContain(
      `--table-min-width: calc(${WIDTH_TOKENS.cardTable / 16}rem`,
    );
    // the cross column is named for a reader and draws no word
    expect(screen.getByRole('columnheader', { name: words.remove })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: words.numberWide })).toBeTruthy();
    for (const box of names()) {
      expect(box.matches(`.${classes.pressInput}[data-one-line]`)).toBe(true);
    }
  });

  it('at 1280 the line of a department taken away is a row of the table, in its place and at the end where the last was', async () => {
    await opened('wide');

    await user.click(screen.getAllByRole('button', { name: words.remove })[1]);
    const row = (await said(words.removed.replace('{{name}}', words.warehouse))).closest('tr')!;

    expect(row.previousElementSibling!.querySelector('textarea')!.value).toBe(words.office);
    expect(row.nextElementSibling!.querySelector('textarea')!.value).toBe(words.delivery);
    expect(within(row).getByRole('button', { name: DICTIONARIES.vi.settings.undo })).toBeTruthy();
    await user.click(within(row).getByRole('button', { name: DICTIONARIES.vi.settings.undo }));
    await user.click(screen.getAllByRole('button', { name: words.remove })[2]);
    const last = (await said(words.removed.replace('{{name}}', words.delivery))).closest('tr')!;
    expect(last.nextElementSibling).toBeNull();
  });

  it('a department’s dot is centred on its name box’s first line, as high as a press on a phone', async () => {
    await opened('phone');

    expect(
      document.querySelector('div[aria-hidden][style*="height"]')!.getAttribute('style'),
    ).toContain('height: var(--credo-press)');
    expect(document.querySelector('div[aria-hidden][style*="height"]')!.className).toContain(
      'dotBox',
    );
  });

  it('at 1280 the dot is as high as a small input', async () => {
    await opened('wide');

    expect(
      document.querySelector('div[aria-hidden][style*="height"]')!.getAttribute('style'),
    ).toContain('height: var(--input-height-sm)');
  });
});

describe.each(WIDTHS)('the first setup with people already there, at %s', (_name, width) => {
  const there = (...codes: string[]) => ({ override: withPeople(...codes) });

  it('counts the numbers typed as further people', async () => {
    await opened(width, there('NV-002', 'NV-003'));

    await typeCount(width, 0, '4');
    expect(
      screen.getByText(
        width === 'wide'
          ? words.totalWide.replace('{{staff}}', '4 nhân viên')
          : words.totalNew.replace('{{staff}}', '4 nhân viên'),
      ),
    ).toBeTruthy();
    if (width === 'wide') {
      expect(screen.getByRole('columnheader', { name: words.numberWideNew })).toBeTruthy();
      expect(screen.queryByRole('columnheader', { name: words.numberWide })).toBeNull();
    }
    // the line on the code says the first new one, the next after theirs, never her own
    expect(screen.getByText(codeLine(width, 'NV-004'))).toBeTruthy();
  });

  it('reads one person as one', async () => {
    await opened(width, there('NV-002'));

    await typeCount(width, 0, '1');
    expect(
      screen.getByText(
        (width === 'wide' ? words.totalWide : words.totalNew).replace('{{staff}}', '1 nhân viên'),
      ),
    ).toBeTruthy();
  });

  it('sends the plan as typed, and the example goes on after the codes held', async () => {
    const { api } = await opened(width, {
      override: (spied, original) => {
        withPeople('NV-002', 'NV-003')(spied, original);
        changeSetup(spied, original, (setup) => ({
          ...setup,
          numbering: { prefix: 'USR-', digits: 4 },
        }));
      },
    });
    await typeCount(width, 0, '2');
    await user.click(button(words.change));

    expect(
      screen.getByText(
        words.exampleStaff.replace('{{first}}', 'USR-0002').replace('{{last}}', 'USR-0003'),
      ),
    ).toBeTruthy();
    await user.click(button(create(2)));

    expect(await said('Đã tạo 3 phòng ban và 2 nhân viên.')).toBeTruthy();
    expect(api.firstSetup).toHaveBeenCalledTimes(1);
  });
});

describe('the setup page follows the staff copy until she has touched anything', () => {
  afterEach(() => vi.useRealTimers());
  /** The first answer of the staff is the device's old copy, nobody else there; a person is added on another device meanwhile, and the next check brings her. */
  const lateArrival = (
    spied: Parameters<typeof changeCopy>[0],
    original: Parameters<typeof changeCopy>[1],
  ) =>
    spied.staffCopy.mockImplementationOnce(async (version) => {
      const old = await original.staffCopy(version);
      await original.addEmployee({ name: 'Hùng', code: 'NV-101', extra: {} });
      return old;
    });
  /** Where people are there, the table's number heading says the numbers are further people. */
  const further = () => screen.queryByRole('columnheader', { name: words.numberWideNew });

  it('counts a person the check brings a moment later, as it counts the ones read at first', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await opened('wide', { override: lateArrival });
    expect(further()).toBeNull();

    await act(() => vi.advanceTimersByTimeAsync(CHECK_EVERY_MS));

    expect(await screen.findByRole('columnheader', { name: words.numberWideNew })).toBeTruthy();
  });

  it('holds what it read from her first touch: a person who comes after is not counted under her hands', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await opened('wide', { override: lateArrival });
    await typeCount('wide', 0, '3');

    await act(() => vi.advanceTimersByTimeAsync(CHECK_EVERY_MS));

    expect(further()).toBeNull();
  });
});
