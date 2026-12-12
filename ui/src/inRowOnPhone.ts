import { createContext } from 'react';

/** Whether the `ActionRow` a button stands in is on a phone, where its buttons take the row's full width (and so the phone's 48 px): the row gives it, a button outside a row has none. */
export const InRowOnPhone = createContext(false);
