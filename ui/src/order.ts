/** Two words in Vietnamese order, whatever the screen's language: "Dương" before "Đặng", numbers by
 * their value. The one place a text collator is written, as `number.ts` and `day.ts` write a number
 * and a day; every list of Vietnamese names is ordered by it. */
const VIETNAMESE = new Intl.Collator('vi', { numeric: true });
export const inOrder = (a: string, b: string) => VIETNAMESE.compare(a, b);
