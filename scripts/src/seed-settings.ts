import {
  type ShownGroup,
  CREDO_COLOUR,
  configDocSchema,
  reconcileOn,
  ROUTES,
  settingsShownOf,
  type TenantConfig,
} from '@credo/shared';
import type { DemoKind } from '@credo/shared/demo-kinds';
import { seedFields } from './seed-fields';
import { type SeedCtx, Stop } from './seed-prompt';

/** Every setting a kind may name beside the colour and the prices: the section of the company's Settings it is
 * saved from, what a line calls it, what a line says of the company's own and of one left unset. */
const NAMED: Record<
  Exclude<keyof DemoKind['settings'], 'colour' | 'prices'>,
  readonly [section: ShownGroup, words: string, chosen: string, left: string]
> = {
  failReasons: [
    'deliveries',
    'the reasons for a delivery not made',
    'as the company wrote them',
    "as credo's: the root may not set them",
  ],
  cancelReasons: [
    'orders',
    'the reasons for a cancelled order',
    'as the company wrote them',
    "as credo's: the root may not set them",
  ],
  quantityPicks: [
    'orders',
    'the ready numbers of a quantity',
    'as the company chose them',
    'unset: the root may not set them',
  ],
  photoYears: [
    'deliveries',
    'how long photos are kept',
    'as the company chose it',
    'for ever: the root may not set it',
  ],
  shopPlace: [
    'deliveries',
    "the shop's place",
    'as the company set it',
    'unset: the root may not set it',
  ],
  placeFromPhoto: [
    'deliveries',
    'a place from a delivery photo',
    'as the company chose it',
    'off: the root may not set it',
  ],
  speakToType: [
    'deliveries',
    'speaking in place of typing',
    'as the company chose it',
    'off: the root may not set it',
  ],
  changeDriver: [
    'deliveries',
    'changing a note’s driver',
    'as the company chose it',
    'off: the root may not set it',
  ],
  deliverySlip: [
    'deliveries',
    'the paper slip',
    'as the company chose it',
    'off: the root may not set it',
  ],
  owedLate: [
    'orders',
    'late orders with no driver',
    'as the company chose it',
    'off: the root may not set it',
  ],
  repackOnCorrect: [
    'orders',
    'the first step again after a change of products',
    'as the company chose it',
    'off: the root may not set it',
  ],
  usualPlaces: [
    'orders',
    'usual delivery addresses',
    'as the company chose it',
    'off: the root may not set it',
  ],
  orderMemos: [
    'orders',
    'memos on orders',
    'as the company chose it',
    'off: the root may not set it',
  ],
  deliverTomorrow: [
    'orders',
    'new orders set to deliver tomorrow',
    'as the company chose it',
    'off: the root may not set it',
  ],
  orderAgain: [
    'orders',
    'a customer’s last order offered on a new one',
    'as the company chose it',
    'off: the root may not set it',
  ],
  walkInNoName: [
    'orders',
    'walk-in buyers with no name',
    'as the company chose it',
    'off: the root may not set it',
  ],
  orderByMessage: [
    'orders',
    'orders with no products',
    'as the company chose it',
    'off: the root may not set it',
  ],
  speakMessage: [
    'orders',
    'speaking what the customer sent',
    'as the company chose it',
    'off: the root may not set it',
  ],
  rowGoods: [
    'orders',
    'pieces and products on the orders’ list',
    'as the company chose it',
    'off: the root may not set it',
  ],
  changedMark: [
    'deliveries',
    'the mark on a changed note for its driver',
    'as the company chose it',
    'off: the root may not set it',
  ],
  customerTracking: [
    'orders',
    'the customer’s link to an order',
    'as the company chose it',
    'off: the root may not set it',
  ],
};

/**
 * The settings area of `pnpm seed`: sets what the kind says of the company's own settings where the company
 * has not chosen them. Prices (whether a price is required) are set where none was chosen; the colour where it
 * is still credo's own (where credo hides the colour from the company, its save is refused: said in one line, the rest
 * is saved). Đối soát, which a company made from now on starts with off, is turned on for a kind that closes its drivers'
 * days where the root may set that section (else one line says it stays off). Any other setting the kind names is set where
 * the company saved none and its root may set that section. The kind's own fields of orders and of delivery notes are laid down first,
 * where the company holds none of its own (`seedFields`). What the company chose stays, said in one line, save Đối soát: a new company is written off as a root's own off is, so it is turned on again. A second run sets nothing. With
 * `check` it reads and says what it would set (`would set ...`) and writes nothing.
 */
export async function seedSettings(ctx: SeedCtx): Promise<void> {
  const { call, read, auth, out, check, kind, tally } = ctx;
  for (const document of ['orders', 'deliveries'] as const) {
    const fields = kind.documents?.[document];
    if (fields) await seedFields(ctx, document, fields, { onlyWhereNone: true });
  }
  const doc = read(configDocSchema, await call('GET', ROUTES.config, auth), 'the settings');
  const { colour, prices } = kind.settings;
  const sets: Partial<TenantConfig> = {};
  const said: string[] = [];
  if (doc.config.prices === undefined) {
    sets.prices = prices;
    said.push(`prices ${prices ? 'required' : 'not required'}`);
  } else if (doc.config.prices !== prices) {
    out(
      `settings: prices left as the company chose them (${doc.config.prices ? 'required' : 'not required'})`,
    );
  }
  if (doc.config.colour.toLowerCase() === CREDO_COLOUR) {
    if (colour.toLowerCase() !== CREDO_COLOUR) {
      sets.colour = colour;
      said.push(`the colour ${colour}`);
    }
  } else if (doc.config.colour.toLowerCase() !== colour.toLowerCase()) {
    out(`settings: the colour left as the company chose it (${doc.config.colour})`);
  }
  // A company made from now on starts with Đối soát off; a kind whose office closes the days turns it on.
  if (kind.reconcile && !reconcileOn(doc.config)) {
    if (settingsShownOf(doc.shown).reconcile) {
      sets.reconcile = true;
      said.push('Đối soát on');
    } else {
      out(
        'settings: Đối soát left off: the root may not set it (tick it in the console, then run again)',
      );
    }
  }
  for (const field of Object.keys(NAMED) as (keyof typeof NAMED)[]) {
    const [section, words, chosen, left] = NAMED[field];
    const wanted = kind.settings[field];
    const own = doc.config[field];
    if (wanted === undefined || JSON.stringify(own) === JSON.stringify(wanted)) continue;
    if (own !== undefined) out(`settings: ${words} left ${chosen}`);
    else if (settingsShownOf(doc.shown)[section]) {
      Object.assign(sets, { [field]: wanted });
      said.push(words);
    } else {
      out(`settings: ${words} left ${left} (tick the section in the console, then run again)`);
    }
  }
  if (said.length === 0) {
    out('settings: nothing to set');
    return;
  }
  if (check) {
    for (const line of said) out(`would set ${line}`);
    return;
  }
  tally.settings = 0;
  const save = async (change: Partial<TenantConfig>) =>
    read(
      configDocSchema,
      await call('PUT', ROUTES.config, auth, {
        config: { ...doc.config, ...change },
        version: doc.version,
      }),
      'the saved settings',
    );
  try {
    await save(sets);
  } catch (error) {
    // Where credo hides the Branding group from the company, the colour is not its to save: a 403 on a save that holds it.
    if (!(error instanceof Stop && error.http === 403 && sets.colour !== undefined)) throw error;
    out('settings: the colour left as credo hides it (the company may not change its colour)');
    const rest = { ...sets };
    delete rest.colour;
    said.splice(said.indexOf(`the colour ${colour}`), 1);
    if (said.length === 0) return;
    await save(rest);
  }
  tally.settings = said.length;
  for (const line of said) out(`settings: set ${line}`);
}
