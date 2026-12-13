import { byCode, driversOf, type StaffCopyData } from '@credo/shared';
import { type Api, ApiError } from '../src/api';

type Reads = Pick<Api, 'staffCopy'>;

/** The staff's copy as anyone of the company is sent it, whole. */
async function staffOf(api: Reads): Promise<StaffCopyData> {
  const copy = await api.staffCopy('');
  if (!copy.changed) throw new Error('a copy asked with no version is answered whole');
  return copy.data;
}

/** One person as the copy holds them; one it lacks fails as a page's read of no one does. */
export async function personOf(api: Reads, id: string) {
  const found = (await staffOf(api)).people.find(({ employee }) => employee.id === id);
  if (!found) throw new ApiError(404);
  return found;
}

/** The people alone, in code order. */
export const employeesOf = async (api: Reads) =>
  (await staffOf(api)).people.map(({ employee }) => employee).sort(byCode);

/** The people the app offers as a driver. */
export async function driversIn(api: Reads) {
  const { setup } = await staffOf(api);
  return driversOf(setup, await employeesOf(api));
}

/** The version a person is at now, which a change to them is sent over. */
export const versionOf = async (api: Reads, id: string) => (await personOf(api, id)).version;
