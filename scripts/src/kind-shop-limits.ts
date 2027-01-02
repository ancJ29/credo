import { buildApp } from '@credo/bff';
import { ROOT_NAME } from '@credo/bff/clients';
import { newId } from '@credo/bff/ids';
import {
  ADDRESS_MAX,
  type ActivityClient,
  CANCEL_REASON_MAX,
  type CopyName,
  copyRoute,
  dayCopy,
  type CStorageClient,
  type CustomField,
  DEFAULT_LINE,
  deliveryRoutes,
  driversOf,
  flowOfLine,
  type Line,
  LINES_MAX,
  type ListSetupDoc,
  NAME_MAX,
  newFiledId,
  NOTE_MAX,
  orderRoutes,
  type PhotoAddressReply,
  pointOf,
  PICK_CELLS_MAX,
  type Product,
  PROOF_MAX,
  ROUTES,
  type SavedCustomer,
  type SavedDelivery,
  type SavedOrder,
  type SavedProduct,
  type StaffCopyData,
  type StoredCustomers,
  type StoredProducts,
  vietnamDay,
  type StoredOrders,
} from '@credo/shared';
import { companyCalls, ownSteps, pictures, stepTo } from './days-make';
import { type PhotoSink, sendPicture } from './running/photo-store';

/** The records of a shop that stand at the app's limits: a customer, two orders and their delivery notes (none where the
 * company names nobody who drives). */
export type ShopLimits = { customer: string; orders: string[]; deliveries: string[] };

/** `words` said again until it fills `max` letters exactly, ending in no space (a field is trimmed). */
export const filledTo = (words: string, max: number) =>
  words
    .repeat(Math.ceil(max / words.length))
    .slice(0, max)
    .replace(/ $/, '.');

const WORDS = {
  customer:
    'Công ty TNHH Thương mại và Dịch vụ Tổng hợp Bình Minh Phương Đông, chi nhánh các tỉnh miền Đông Nam Bộ, ',
  address:
    'Số 128/45/7 đường Nguyễn Thị Minh Khai, tổ 12, khu phố 3, phường Tân Định, thành phố Thủ Dầu Một, tỉnh Bình Dương (cổng sau, cạnh kho số 2), ',
  note: 'Gọi trước khi giao khoảng 30 phút, giao trong giờ hành chính, hàng để ở kho phía sau, nhờ bảo vệ mở cổng, đếm đủ từng món rồi mới ký nhận. ',
  notDelivered:
    'Đến nơi thì kho đã đóng cửa, gọi ba lần không ai nghe máy, bảo vệ không được nhận thay nên mang hàng về, ',
  cancelled:
    'Khách báo đổi kế hoạch, cửa hàng đang sửa chữa nên chưa nhận được hàng, hẹn đặt lại sau khi mở cửa, ',
  product: 'Sản phẩm tên dài loại dùng hằng ngày, nhiều màu nhiều cỡ, đóng gói theo lốc mười cái, ',
};

/** The shop's own fields of its orders (two of them read on the note) and of its delivery notes, their names
 * long as a company's may be. */
const ownField = (key: string, vi: string, en: string, onNote?: true): CustomField => ({
  key,
  label: { vi, en },
  kind: 'text',
  options: [],
  inList: false,
  ...(onNote ? { onNote } : {}),
});
const ORDER_FIELDS = [
  ownField('orderChannel', 'Ghi chú kênh đặt hàng', 'Order channel note', true),
  ownField(
    'receiverPhone',
    'Số điện thoại người nhận tại chành xe',
    'Receiver’s phone at the carrier',
    true,
  ),
  ownField('otherAddress', 'Địa chỉ giao khác', 'Another delivery address'),
];
const NOTE_FIELDS = [ownField('crates', 'Số thùng', 'Crates')];

/** The lines of the picked order, and the words of a field of one's own words each line fills. */
const PICKED_LINES = 10;
const PICKED_WORDS = 3;

/** Ten products' lines, each with every option of a ticked choice and three words of a ticked list of words (the
 * product's own first, then other products'), 10 of each; none where no field is picked on orders. */
function pickedOf(fields: readonly CustomField[], products: readonly Product[]) {
  const ticked = fields.filter((field) => field.pickedOnOrder);
  if (ticked.length === 0) return [];
  const wordsOfProduct = ({ extra }: Product, key: string) => {
    const held = extra[key];
    return Array.isArray(held) ? held.filter((word) => typeof word === 'string') : [];
  };
  return products.slice(0, PICKED_LINES).flatMap((product) => {
    let combinations: Record<string, string>[] = [{}];
    for (const { key, kind, options } of ticked) {
      const values =
        kind === 'choices'
          ? options.map((option) => option.value)
          : [...new Set([product, ...products].flatMap((one) => wordsOfProduct(one, key)))].slice(
              0,
              PICKED_WORDS,
            );
      if (values.length === 0) continue;
      combinations = combinations.flatMap((of) => values.map((value) => ({ ...of, [key]: value })));
    }
    const cells = combinations
      .filter((of) => Object.keys(of).length > 0)
      .slice(0, PICK_CELLS_MAX)
      .map((of) => ({ of, quantity: 10 }));
    return cells.length === 0
      ? []
      : [{ productId: product.id, quantity: cells.length * 10, cells }];
  });
}

/** Records a run of a command may change, one for each act it does: confirmed orders nobody was given, two widths of
 * three acts each, and waiting notes of the driver's, three acts of one width. */
export const SPARE_ORDERS = 6;
export const SPARE_NOTES = 3;

/**
 * Writes the records at the app's limits, and the spare ones, into a company just filled, through the app's own routes, by its root and, for a
 * delivery, by the first of its people who drives: the longest customer name and address, an order of as many lines as a
 * form takes (products are added where the company holds fewer) with the longest note, delivered with the most photos,
 * and a second one not delivered and then cancelled, each with the longest reason. Every step and the driver are read
 * from the company's own settings; where nobody drives, the orders stand with no delivery note.
 *
 * Beside them: a draft; an order sent with a carrier and not delivered; a waiting note of a customer with no phone and
 * no address, to an address given at the send (the office is offered to keep it); and the spare ones (`SPARE_ORDERS`, `SPARE_NOTES`), which the lists
 * returned do not name, so that a command may change them.
 */
export async function makeLimits({
  storage,
  code,
  password,
  activity,
  photos,
}: {
  storage: CStorageClient;
  code: string;
  password: string;
  activity: ActivityClient;
  photos: PhotoSink;
}): Promise<ShopLimits> {
  const app = buildApp({
    storage,
    now: Date.now,
    activity,
    photoStore: photos.store,
    origin: 'http://localhost',
    serviceKey: 'the local shops',
    logger: false,
  });
  try {
    const { call, signIn } = companyCalls(app, code);
    const root = await signIn(ROOT_NAME, password);
    for (const [route, fields] of [
      [ROUTES.orderFields, ORDER_FIELDS],
      [ROUTES.deliveryFields, NOTE_FIELDS],
    ] as const) {
      const { version, setup } = await call<ListSetupDoc>('GET', route, root);
      // after those the company holds, which stay: its own fields are read on its records
      const held = setup.customFields;
      const added = fields.filter((field) => !held.some((one) => one.key === field.key));
      await call('PUT', route, root, { setup: { customFields: [...held, ...added] }, version });
    }
    const copy = async <T>(name: CopyName) =>
      (await call<{ data: T }>('GET', copyRoute(name), root)).data;

    const { record: held } = (await copy<StoredCustomers>('customers')).records[0] ?? {
      record: { extra: {} },
    };
    const { record: customer } = await call<SavedCustomer>('POST', ROUTES.customers, root, {
      name: filledTo(WORDS.customer, NAME_MAX),
      extra: { ...held.extra, address: filledTo(WORDS.address, ADDRESS_MAX) },
    });

    const products = (await copy<StoredProducts>('products')).records.map(({ record }) => record);
    // a priced one where there is one: a company that requires prices takes no line without
    const like = products.find((one) => one.price !== undefined) ?? products[0];
    const lines = products.slice(0, LINES_MAX).map((one) => one.id);
    for (let at = lines.length; at < LINES_MAX; at += 1) {
      const { record } = await call<SavedProduct>('POST', ROUTES.products, root, {
        name:
          at === products.length
            ? filledTo(WORDS.product, NAME_MAX)
            : `${like.name.slice(0, NAME_MAX - 10)} (${at + 1})`,
        unit: like.unit,
        ...(like.price === undefined ? {} : { price: like.price }),
        stocked: false,
        extra: like.extra,
      });
      lines.push(record.id);
    }

    const staff = await copy<StaffCopyData>('staff');
    const ready = new Set(
      staff.people.filter((one) => one.signIn.ready).map((one) => one.employee.id),
    );
    const drivers = driversOf(
      staff.setup,
      staff.people.map(({ employee }) => employee),
    ).filter(({ id }) => ready.has(id));
    // the owner drives only where no one else does
    const owner = staff.people.find(({ employee }) => employee.owner)?.employee.id;
    const driver = drivers.find(({ id }) => id !== owner) ?? drivers[0];
    const driving = driver && (await signIn(driver.code, password));

    const flow = flowOfLine((await copy<{ line?: Line }>('list-fields')).line ?? DEFAULT_LINE);
    const orderSteps = ownSteps(
      flow,
      'order',
      { id: '', state: 'confirmed' },
      { root: true, permissions: {} },
    );
    const noteSteps = ownSteps(
      flow,
      'request',
      { id: '', state: 'waiting', driver: { id: '' } },
      { root: false, permissions: {}, employeeId: '' },
    );

    const today = vietnamDay(Date.now());
    /** An order written; `body` is its customer, lines and what else it says. */
    const written = async (body: object) => {
      let saved = await call<SavedOrder>('POST', ROUTES.orders, root, {
        id: newFiledId('orders', today, newId()),
        ...body,
      });
      const id = saved.record.id;
      const press = async (url: string, more: object = {}) => {
        saved = await call<SavedOrder>('POST', url, root, { version: saved.v, ...more });
      };
      return { id, press, saved: () => saved };
    };
    /** An order written, confirmed and moved through the company's own steps. */
    const confirmed = async (body: object) => {
      const order = await written(body);
      await order.press(orderRoutes.confirm(order.id));
      for (const status of orderSteps) {
        await order.press(...stepTo(flow, order.saved().record, status));
      }
      return order;
    };
    /** A confirmed order given to the driver, where somebody drives. */
    const given = async (body: object, send: object = {}) => {
      const order = await confirmed(body);
      if (driver) {
        await order.press(orderRoutes.send(order.id), {
          id: newFiledId('deliveries', today, newId()),
          driverId: driver.id,
          day: today,
          ...send,
        });
      }
      const { v, request } = order.saved();
      const note = request && {
        id: request.record.id,
        v: request.v,
        point: pointOf(request.record.customer.extra),
      };
      return { id: order.id, v, note };
    };

    const full = {
      customerId: customer.id,
      lines: lines.map((productId) => ({ productId, quantity: 1 })),
      extra: {
        orderChannel: 'Zalo',
        receiverPhone: '0912 345 678',
        otherAddress: filledTo(WORDS.address, ADDRESS_MAX),
      },
      note: filledTo(WORDS.note, NOTE_MAX),
    };
    const atLimits = {
      driverNote: filledTo(WORDS.note, NOTE_MAX),
      extra: { crates: '12' },
    };
    const delivered = await given(full, atLimits);
    const stopped = await given(full, atLimits);
    let version = stopped.v;
    if (driving && delivered.note && stopped.note) {
      const { note } = delivered;
      let v = note.v;
      for (const status of noteSteps) {
        ({ v } = await call<SavedDelivery>('POST', deliveryRoutes.status(note.id), driving, {
          version: v,
          status,
        }));
      }
      const images = await pictures();
      const kept: string[] = [];
      for (let at = 0; at < PROOF_MAX; at += 1) {
        const address = async (body: object) => {
          const url = deliveryRoutes.photoAddress(note.id);
          return (await call<PhotoAddressReply>('POST', url, driving, body)).url;
        };
        const picture = images[at % images.length];
        kept.push(await sendPicture(photos, picture, Date.now(), address, note.point));
      }
      await call('POST', deliveryRoutes.deliver(note.id), driving, { version: v, photos: kept });
      // the note not delivered is taken first too: a shop whose driver takes the goods first reports no other
      let stoppedV = stopped.note.v;
      for (const status of noteSteps) {
        const url = deliveryRoutes.status(stopped.note.id);
        const body = { version: stoppedV, status };
        ({ v: stoppedV } = await call<SavedDelivery>('POST', url, driving, body));
      }
      await call('POST', deliveryRoutes.fail(stopped.note.id), driving, {
        version: stoppedV,
        reason: filledTo(WORDS.notDelivered, CANCEL_REASON_MAX),
      });
      // a driver is answered no order: its version is read as the office reads it
      const { records } = await copy<StoredOrders>(dayCopy('orders', today));
      version = records.find(({ record }) => record.id === stopped.id)!.v;
    }
    await call('POST', orderRoutes.cancel(stopped.id), root, {
      version,
      reason: filledTo(WORDS.cancelled, CANCEL_REASON_MAX),
    });

    const short = {
      customerId: customer.id,
      lines: [{ productId: lines[0], quantity: 1 }],
      extra: {},
    };
    await written(short);

    const sent = await confirmed(short);
    await sent.press(orderRoutes.outside(sent.id), {
      outside: { how: 'carrier', carrier: 'Chành xe Phương Đông', code: 'PD-0012345' },
    });

    // no phone and no address of the customer's own: the office is offered to keep the place for them
    const { record: bare } = await call<SavedCustomer>('POST', ROUTES.customers, root, {
      name: 'Khách chưa có số điện thoại',
      extra: {},
    });
    const noContact = await given(
      { ...short, customerId: bare.id },
      { place: { address: 'Kho tạm sau chợ đầu mối, cổng số 3' } },
    );

    for (let at = 0; at < SPARE_ORDERS; at += 1) await confirmed(short);
    if (driver) for (let at = 0; at < SPARE_NOTES; at += 1) await given(short);

    // Where the company picks fields on its orders, one more order of ten lines, each with every combination filled.
    const picked = pickedOf(
      (await copy<{ products: CustomField[] }>('list-fields')).products,
      (await copy<StoredProducts>('products')).records.map(({ record }) => record),
    );
    const bySize =
      picked.length === 0
        ? []
        : [await given({ customerId: customer.id, lines: picked, extra: {} })];

    return {
      customer: customer.id,
      orders: [delivered.id, stopped.id, sent.id, noContact.id, ...bySize.map(({ id }) => id)],
      deliveries: [
        delivered.note,
        stopped.note,
        noContact.note,
        ...bySize.map(({ note }) => note),
      ].flatMap((note) => (note ? [note.id] : [])),
    };
  } finally {
    await app.close();
  }
}
