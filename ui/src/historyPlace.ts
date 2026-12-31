/** Whether the history holds nothing before the entry shown: its place as the router numbers it, which a reload
 * keeps. A router that numbers none (one in memory) names its first entry's key `default`. */
export const firstEntry = (key: string) => {
  const place = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof place === 'number' ? place === 0 : key === 'default';
};
