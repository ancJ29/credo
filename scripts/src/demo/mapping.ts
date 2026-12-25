/** One partner's own copy of a client: the code it was made under. */
type Copy = { partner: string; code: string };

type DemoClient = {
  /** The invented company, the same in every copy. */
  company: string;
  copies: Copy[];
};

/**
 * The mapping of ridge's demo copies, labels and codes alone: which client each partner has a copy of,
 * and its invented company. A code is the company's name without marks and the copy's number, never
 * the partner's label. The label to a partner's name is kept outside git. The copies stand on ridge and
 * nothing makes them any more; `root-password.ts` sets their roots' passwords.
 */
const CLIENTS: Record<string, DemoClient> = {
  A: {
    company: 'Vật liệu Quảng Tín Đạt',
    copies: [
      { partner: 'p1', code: 'vat-lieu-quang-tin-dat-1' },
      { partner: 'p2', code: 'vat-lieu-quang-tin-dat-2' },
      { partner: 'p3', code: 'vat-lieu-quang-tin-dat-3' },
    ],
  },
  B: {
    company: 'Phân phối Lộc Vượng Hải',
    copies: [
      { partner: 'p1', code: 'phan-phoi-loc-vuong-hai-1' },
      { partner: 'p2', code: 'phan-phoi-loc-vuong-hai-2' },
      { partner: 'p3', code: 'phan-phoi-loc-vuong-hai-3' },
    ],
  },
};

/** Every copy, flat, with its client. */
export const allCopies = () =>
  Object.entries(CLIENTS).flatMap(([client, { company, copies }]) =>
    copies.map((copy) => ({ client, company, ...copy })),
  );

/** The copy a code names, or nothing: a code outside the mapping is never touched. */
export const copyOfCode = (code: string) => allCopies().find((copy) => copy.code === code);
