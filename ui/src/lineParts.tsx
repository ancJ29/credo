import { Fragment, type ReactNode } from 'react';

/** A list row's grey line made of parts (a code, an amount, a person's name) joined by " · ": a part stays whole on one line, so where the line is too narrow it breaks between parts, never inside one. */
export function lineParts(parts: (string | undefined)[]): ReactNode {
  const kept = parts.filter((part): part is string => Boolean(part));
  return kept.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span style={{ whiteSpace: 'nowrap' }}>{index < kept.length - 1 ? `${part} ·` : part}</span>
    </Fragment>
  ));
}
