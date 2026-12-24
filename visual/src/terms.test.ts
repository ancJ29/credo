// @vitest-environment node
import { readFileSync } from 'node:fs';
import { TERMS } from '@credo/ui/words';
import { describe, expect, it } from 'vitest';
import { PARTS, PEOPLE, WALKS } from './walks';

/** Every Vietnamese text of the walks page, by its place: the people's and parts' names, each walk's
 * title, each screen's sentence, and each question's translation (keyed by its English words). */
const QUESTIONS = JSON.parse(
  readFileSync(new URL('../site/questions-vi.json', import.meta.url), 'utf8'),
) as Record<string, string>;

const TEXTS: [string, string][] = [
  ...PEOPLE.map((person) => [`people.${person.id}`, person.name.vi] as [string, string]),
  ...PARTS.map((part) => [`parts.${part.id}`, part.name.vi] as [string, string]),
  ...WALKS.flatMap((walk) => [
    [`walks.${walk.id}.title`, walk.title.vi] as [string, string],
    ...walk.screens.map(
      (screen) => [`walks.${screen.id}.sentence`, screen.sentence.vi] as [string, string],
    ),
  ]),
  ...Object.entries(QUESTIONS).map(
    ([english, vi]) => [`question.${english}`, vi] as [string, string],
  ),
];

/** Where a variant stays on the walks page, each with its reason: the walks have no `vi.ts` keys, so
 * a place is the start of `people.<id>`, `parts.<id>`, `walks.<screen id>.sentence` or
 * `question.<the English question>`. */
const OWN_CUSTOMER = "an operator's client";
const KEPT: { term: string; at: string; why: string }[] = [
  {
    term: 'a delivery note',
    at: 'walks.driver-1-today.sentence',
    why: "names the driver's menu by its name, held until the partner's words file is back",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.admin-lists.title',
    why: "a company's own customers, the walk of their list and import",
  },
  ...[
    'lists-1-customers',
    'lists-4-customers-added',
    'lists-10-customer',
    'lists-11-customer-no-note',
    'lists-14-customer-saved',
    'lists-15-customer-conflict',
    'lists-18-customer-new',
    'lists-21-customer-added',
    'lists-22-customers-search',
    '29-settings-customers',
    'op-35-client-customer-setup',
  ].map((screen) => ({
    term: OWN_CUSTOMER,
    at: `walks.${screen}.sentence`,
    why: "a company's own customers, the screen of their list, page, note, add or import",
  })),
  {
    term: OWN_CUSTOMER,
    at: 'walks.lists-23-customer-delete-asked.sentence',
    why: "a company's own customer, the screen of the question before a delete",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.orders-21-quick-view.sentence',
    why: "a company's own customer, the screen of an order's quick view",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.orders-20-customers-refused.sentence',
    why: "a company's own customers, the address a person who may not see them types",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.orders-1-list',
    why: "an order's customer, a column of the orders list",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.orders-2-new',
    why: "an order's customer, chosen on the new order",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.orders-6-request',
    why: "a delivery request's customer, named on the request",
  },
  {
    term: OWN_CUSTOMER,
    at: 'walks.driver-2-request',
    why: "a delivery request's customer, as the driver reads it",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Is this what the office needs to see about its customers',
    why: "a company's own customers, the question about their list",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Would the admin know which customers will be added',
    why: "a company's own customers, the question about their import",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Does this show the office what the old app showed about a customer',
    why: "a company's own customer, the question about their page",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Does a customer with no note',
    why: "a company's own customer, the question about an empty note",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Would the office know the name of a new customer',
    why: "a company's own customer, the question about adding one",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Would the office know the customer is now in the list',
    why: "a company's own customer, the question about the list after an add",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Would the office find a customer this way',
    why: "a company's own customer, the question about its list's search",
  },
  {
    term: OWN_CUSTOMER,
    at: 'question.Would the admin know where to add a field every customer carries',
    why: "a company's own customers, the question about their own fields",
  },
];

describe('the walks page words', () => {
  it('The page has every text to read: the people, the parts, each walk and screen, each question', () => {
    expect(TEXTS.length).toBeGreaterThan(Object.keys(QUESTIONS).length);
    expect(TEXTS.every(([, text]) => text.trim() !== '')).toBe(true);
  });

  it.each(TERMS.map((term) => [term.thing, term] as const))(
    'names %s one way: no variant is left in a title, a sentence, a name or a question',
    (thing, term) => {
      const left = TEXTS.filter(
        ([place, text]) =>
          term.variants.some((variant) => variant.test(text)) &&
          !KEPT.some((kept) => kept.term === thing && place.startsWith(kept.at)),
      ).map(([place, text]) => `${place}: ${text}`);

      expect(left).toEqual([]);
    },
  );

  it('Each place a variant is kept still holds a text that has it, so a stale entry goes red', () => {
    const stale = KEPT.filter((kept) => {
      const term = TERMS.find((one) => one.thing === kept.term);
      return !TEXTS.some(
        ([place, text]) =>
          place.startsWith(kept.at) && (term?.variants ?? []).some((variant) => variant.test(text)),
      );
    }).map((kept) => kept.at);

    expect(stale).toEqual([]);
  });
});
