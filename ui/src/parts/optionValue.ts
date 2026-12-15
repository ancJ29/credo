/** The longest value an option may hold: the schema's rule (`optionSchema`, 64 letters, digits, "_" and "-"). */
const LONGEST = 64;

/** What a name leaves of itself as a value: accents taken off, lower case, runs of anything else one "-", none at the ends; "option" where nothing is left. */
function baseOf(name: string) {
  const letters = name
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LONGEST - 4)
    .replace(/-+$/g, '');
  return letters === '' ? 'option' : letters;
}

/** The value a new option is stored under, made once from its Vietnamese name ("Khách lẻ" gives `khach-le`, then `khach-le-2`) and different from every one in `taken`, upper or lower case alike. Nothing that is saved is ever made again: a saved option keeps the value its records hold. */
export function optionValueFor(name: string, taken: ReadonlySet<string>) {
  const held = new Set([...taken].map((value) => value.toLowerCase()));
  const base = baseOf(name.trim());
  let value = base;
  for (let n = 2; held.has(value); n++) value = `${base}-${n}`;
  return value;
}
