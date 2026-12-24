import { Fragment, type ReactNode } from 'react';

/** A list row's grey line made of parts (a code, an amount, a person's name) joined by " · ": a part stays whole on one line, so where the line is too narrow it breaks between parts, never inside one. No parts give no line, so the row draws its placeholder and no empty description. A row whose stylesheet holds its parts gives its class (`partClass`), which stands in place of the unbroken rule. */
export function lineParts(
  parts: (string | undefined)[],
  partClass?: string,
): ReactNode | undefined {
  const kept = parts.filter((part): part is string => Boolean(part));
  if (kept.length === 0) return undefined;
  return kept.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span
        className={partClass}
        style={partClass === undefined ? { whiteSpace: 'nowrap' } : undefined}
      >
        {index < kept.length - 1 ? `${part} ·` : part}
      </span>
    </Fragment>
  ));
}
