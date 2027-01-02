/** The place of the history's entry shown, as the router numbers it, which a reload keeps; none for a router that
 * numbers none (one in memory). */
export const historyPlace = (): number | undefined => {
  const place = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof place === 'number' ? place : undefined;
};

/** Whether the history holds nothing before the entry shown. A router that numbers none names its first entry's key
 * `default`. */
export const firstEntry = (key: string) => {
  const place = historyPlace();
  return place === undefined ? key === 'default' : place === 0;
};
