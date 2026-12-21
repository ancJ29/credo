import { CREDO_COLOUR, configDocSchema, ROUTES, type TenantConfig } from '@credo/shared';
import { type SeedCtx, Stop } from './seed-prompt';

/**
 * The settings area of `pnpm seed`: sets what the kind says of the company's own settings where the company
 * has not chosen them. Prices (whether a price is required) are set where none was chosen; the colour where it
 * is still credo's own (where credo hides the colour from the company, its save is refused: said in one line, the rest
 * is saved). What the company chose stays, said in one line. A second run sets nothing. With
 * `check` it reads and says what it would set (`would set ...`) and writes nothing.
 */
export async function seedSettings({
  call,
  read,
  auth,
  out,
  check,
  kind,
  tally,
}: SeedCtx): Promise<void> {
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
