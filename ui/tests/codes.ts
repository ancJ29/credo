import type { Api } from '../src/api';
import type { Spied } from './open';

/** The codes a company has changed since the documents were written, by the record's id. */
export type Changed = {
  customers?: Record<string, string>;
  products?: Record<string, string>;
  staff?: Record<string, string>;
  /** People who were deleted since: the record stays, marked, with the code it holds. */
  deleted?: readonly string[];
};

/** The customers', products' and staff's copies as the fake answers them, each code in `changed` moved as if a person had saved it. */
export function changeCodes(spied: Spied, original: Api, changed: Changed) {
  spied.customersCopy.mockImplementation(async (version) => {
    const read = await original.customersCopy(version);
    if (!read.changed) return read;
    const records = read.data.records.map((doc) => ({
      ...doc,
      record: { ...doc.record, code: changed.customers?.[doc.record.id] ?? doc.record.code },
    }));
    return { ...read, data: { ...read.data, records } };
  });
  spied.productsCopy.mockImplementation(async (version) => {
    const read = await original.productsCopy(version);
    if (!read.changed) return read;
    const records = read.data.records.map((doc) => ({
      ...doc,
      record: { ...doc.record, code: changed.products?.[doc.record.id] ?? doc.record.code },
    }));
    return { ...read, data: { ...read.data, records } };
  });
  spied.staffCopy.mockImplementation(async (version) => {
    const read = await original.staffCopy(version);
    if (!read.changed) return read;
    const people = read.data.people.map((doc) => ({
      ...doc,
      employee: {
        ...doc.employee,
        code: changed.staff?.[doc.employee.id] ?? doc.employee.code,
        extra: changed.deleted?.includes(doc.employee.id)
          ? { ...doc.employee.extra, isDeleted: true }
          : doc.employee.extra,
      },
    }));
    return { ...read, data: { ...read.data, people } };
  });
}
