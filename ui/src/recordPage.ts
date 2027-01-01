import { createContext, useContext, useLayoutEffect } from 'react';

/** Whether the route drawn is a record's: the route table says so (`record`), and `Loaded` reads it to tell the frame from the first frame, loader included. */
export const RecordRouteContext = createContext(false);

/** What the frame lends a record page: a call that says "a record's page is drawn", and gives back the call that says it is gone. */
export const RecordPageContext = createContext<(() => () => void) | null>(null);

/** Tells the frame, while `on`, that a record's page is drawn, so a phone's app bar and bottom bar are left out under it (the page draws its own way back and its own foot). Told before the first paint, so the bars are never drawn for one frame, and taken back as the page goes. Nothing where no frame lends it (a part drawn alone, the gallery). */
export function useRecordPage(on: boolean) {
  const register = useContext(RecordPageContext);
  useLayoutEffect(() => (on ? register?.() : undefined), [on, register]);
}
