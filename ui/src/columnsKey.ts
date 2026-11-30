import { createDeviceStore } from './device';

/** Where this device keeps a table's column widths: by the company's code (the operator's own pages have none) and the table. The device alone keeps them; nothing is sent. */
export function columnsKey(table: string) {
  let company = 'operator';
  try {
    company = createDeviceStore(window.localStorage).clientCode() ?? company;
  } catch {
    // storage that is denied leaves the operator's key; the widths are then not read either
  }
  return `credo.columns.${company}.${table}`;
}
