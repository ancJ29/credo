/** The longest value an option may hold: the schema's rule (`optionSchema`, 64 letters, digits, "_" and "-"). */
const LONGEST = 64;

/** How long a value may be and what stands where a name leaves nothing: an option's (64, "option"), or a key that must start with a letter (`letterFirst`, as a status's). */
export type ValueShape = { longest?: number; word?: string; letterFirst?: boolean };

/** What a name leaves of itself as a value: accents taken off, lower case, runs of anything else one "-", none at the ends; the word where nothing is left, and before a name that starts with a digit where a letter must come first. */
function baseOf(name: string, { longest = LONGEST, word = 'option', letterFirst }: ValueShape) {
  const letters = name
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const named =
    letters === '' ? word : letterFirst && /^[0-9]/.test(letters) ? `${word}-${letters}` : letters;
  return named.slice(0, longest - 4).replace(/-+$/g, '');
}

/** The value a new option is stored under, made once from its Vietnamese name ("Khách lẻ" gives `khach-le`, then `khach-le-2`) and different from every one in `taken`, upper or lower case alike. Nothing that is saved is ever made again: a saved option keeps the value its records hold. */
export function optionValueFor(name: string, taken: ReadonlySet<string>, shape: ValueShape = {}) {
  const held = new Set([...taken].map((value) => value.toLowerCase()));
  const base = baseOf(name.trim(), shape);
  let value = base;
  for (let n = 2; held.has(value); n++) value = `${base}-${n}`;
  return value;
}
