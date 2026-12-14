import type { ReactNode } from 'react';
import { BEFORE_CONFIG, type Brand } from '../brand';
import { drawnLogos } from '../logoSet';
import { Boot } from '../frame/Boot';
import { Settings } from '../parts/Settings';
import { Shell } from '../frame/Shell';
import { SignIn } from '../pages/SignIn';
import { UnknownClient } from '../pages/client/UnknownClient';
import {
  APP_ICON,
  FILLED,
  FORMATTED,
  FRESH,
  LIGHT_LOGO,
  LOGO,
  ROOT,
  TAB_ICON,
  TYPED,
  WHITE,
  WHITE_ICONS,
} from './fixtures';
import type { TenantConfig } from '@credo/shared';

/** The mock's handlers do nothing: no screen here calls a service. */
/* v8 ignore next -- untested: an inert handler, no behaviour to check */
const inert = () => {};

type SettingsProps = Parameters<typeof Settings>[0];

/** What a mock company draws: every one has the logo but the fresh one, a company just made, which draws its mark as the app does where none is uploaded. */
const brandOf = (config: TenantConfig, light = false): Brand => ({
  ...config,
  logo: config === FRESH ? null : LOGO,
  logoOnColour: light ? LIGHT_LOGO : null,
  ...(config === FRESH ? { drawn: drawnLogos(config.name, config.colour) } : {}),
});

/** The pictures a mock company holds: its logo, if it has one, as the data URL itself; its two icons, the stand-in unless it uploaded both. */
const picturesOf = (
  config: TenantConfig,
  light = false,
  icons = false,
): SettingsProps['pictures'] => ({
  logo: config === FRESH ? null : { address: LOGO, version: 'mock' },
  'logo-on-colour': light ? { address: LIGHT_LOGO, version: 'mock' } : null,
  'tab-icon': icons ? { address: TAB_ICON, version: 'mock' } : { address: LOGO, version: '' },
  'app-icon': icons ? { address: APP_ICON, version: 'mock' } : { address: LOGO, version: '' },
});

const settings = (
  config: TenantConfig,
  more: Partial<SettingsProps> = {},
  shell: { userMenuOpen?: boolean; languageMenuOpen?: boolean; shown?: boolean } = {},
  /** What the frame around the page wears, where it is not the form's: the saved look. */
  frame: TenantConfig = config,
  /** Whether the company holds a logo for the coloured header: the page and the frame wear it. */
  light = false,
  /** Whether the company uploaded both icons: the fields and the preview wear them. */
  icons = false,
) => (
  <Shell
    brand={brandOf(frame, light)}
    look={frame}
    user={ROOT.username}
    languages={frame.languages}
    onLanguage={inert}
    onSignOut={inert}
    {...shell}
  >
    <Settings
      status="ready"
      group="branding"
      config={config}
      outcome={null}
      saving={false}
      onSave={inert}
      onRetry={inert}
      onReload={inert}
      pictures={picturesOf(config, light, icons)}
      onPicture={inert}
      pictureOutcome={null}
      {...more}
    />
  </Shell>
);

const signIn = (
  status: 'idle' | 'busy' | 'refused' | 'wait',
  initial?: { username: string; password: string },
  waitSeconds?: number,
  brand: TenantConfig = FILLED,
) => (
  <SignIn
    brand={brandOf(brand)}
    status={status}
    waitSeconds={waitSeconds}
    initial={initial}
    onSubmit={inert}
    onPasskey={inert}
  />
);

type MockState = {
  id: string;
  label: string;
  /** The brand colour the screen is drawn in. */
  colour: string;
  screen: ReactNode;
};

export type MockScreen = {
  /** The walk's screen number. */
  number: number;
  label: string;
  states: MockState[];
};

/** Credo's own colour, which screen 9 is drawn in. */
const CREDO = BEFORE_CONFIG.colour;

/**
 * The screens of piece 1's walk (1 to 6, and 9), each in its states, drawn from fixtures.
 */
export const SCREENS: MockScreen[] = [
  {
    number: 1,
    label: 'Sign in, in the company’s name and colours',
    states: [
      { id: 'empty', label: 'empty', colour: FILLED.colour, screen: signIn('idle') },
      { id: 'filled', label: 'filled', colour: FILLED.colour, screen: signIn('idle', ROOT) },
      { id: 'loading', label: 'loading', colour: FILLED.colour, screen: signIn('busy', ROOT) },
      {
        id: 'formatted',
        label: 'formatted: the name in its colours, the description under it',
        colour: FORMATTED.colour,
        screen: signIn('idle', undefined, undefined, FORMATTED),
      },
    ],
  },
  {
    number: 2,
    label: 'Sign-in refused',
    states: [
      { id: 'failed', label: 'failed', colour: FILLED.colour, screen: signIn('refused', ROOT) },
    ],
  },
  {
    number: 3,
    label: 'Settings: name, logo, colour, languages',
    states: [
      {
        id: 'loading',
        label: 'loading',
        colour: FILLED.colour,
        screen: settings(FILLED, { status: 'loading' }),
      },
      { id: 'empty', label: 'empty: a new company', colour: FRESH.colour, screen: settings(FRESH) },
      { id: 'filled', label: 'filled', colour: FILLED.colour, screen: settings(FILLED) },
      {
        id: 'failed',
        label: 'failed: the page did not load',
        colour: FILLED.colour,
        screen: settings(FILLED, { status: 'failed' }),
      },
      {
        id: 'saving',
        label: 'loading: saving',
        colour: FILLED.colour,
        screen: settings(FILLED, { saving: true, typed: TYPED }, {}, TYPED),
      },
      {
        id: 'save-failed',
        label: 'failed: the save, what was typed kept',
        colour: FILLED.colour,
        screen: settings(FILLED, { outcome: 'failed', typed: TYPED }, {}, TYPED),
      },
      {
        id: 'refused',
        label: 'failed: the save refused, what was typed kept',
        colour: FILLED.colour,
        screen: settings(FILLED, { outcome: 'refused', typed: TYPED }, {}, TYPED),
      },
      {
        id: 'logo-too-large',
        label: 'failed: the logo is too large, the logo kept',
        colour: FILLED.colour,
        screen: settings(FILLED, { logoRefusal: 'logoTooLarge' }),
      },
      {
        id: 'logo-not-image',
        label: 'failed: the logo is not an image, the logo kept',
        colour: FILLED.colour,
        screen: settings(FILLED, { logoRefusal: 'logoNotImage' }),
      },
      {
        id: 'conflict',
        label: 'failed: a newer save exists',
        colour: FILLED.colour,
        screen: settings(FILLED, { outcome: 'conflict', typed: TYPED }, {}, TYPED),
      },
      {
        id: 'typed',
        label: 'typed: a name and colour not yet saved, the frame keeps the saved look',
        colour: FILLED.colour,
        screen: settings(FILLED, { typed: TYPED }, {}, FILLED),
      },
      {
        id: 'formatted',
        label: 'formatted: both fields typed, the frame keeps the saved look',
        colour: FILLED.colour,
        screen: settings(TYPED, { typed: FORMATTED, foldOpen: true }, {}, TYPED),
      },
    ],
  },
  {
    number: 4,
    label: 'Saved: the app shows the new name and colour',
    states: [
      {
        id: 'filled',
        label: 'filled',
        colour: TYPED.colour,
        screen: settings(TYPED, { outcome: 'saved' }),
      },
      {
        id: 'formatted',
        label: 'formatted: saved, the header shows the formatted name',
        colour: FORMATTED.colour,
        screen: settings(FORMATTED, { outcome: 'saved' }),
      },
      {
        id: 'logo-on-colour',
        label:
          'logo for the coloured header: saved at its choice, the header and the preview wear it',
        colour: TYPED.colour,
        screen: settings(
          TYPED,
          { pictureOutcome: { kind: 'logo-on-colour', outcome: 'saved' } },
          {},
          TYPED,
          true,
        ),
      },
      {
        id: 'icons',
        label: 'both icons uploaded: saved at once, the fields and the preview wear them',
        colour: TYPED.colour,
        screen: settings(
          TYPED,
          { pictureOutcome: { kind: 'app-icon', outcome: 'saved' } },
          {},
          TYPED,
          true,
          true,
        ),
      },
    ],
  },
  {
    number: 5,
    label: 'The language switched, from the header’s button',
    states: [
      {
        id: 'filled',
        label: 'filled: the menu open',
        colour: FILLED.colour,
        screen: settings(FILLED, {}, { languageMenuOpen: true }),
      },
    ],
  },
  {
    number: 6,
    label: 'The service down at start',
    states: [
      {
        id: 'loading',
        label: 'loading',
        colour: FRESH.colour,
        screen: <Boot status="loading" onRetry={inert} />,
      },
      {
        id: 'failed',
        label: 'failed',
        colour: FRESH.colour,
        screen: <Boot status="unavailable" onRetry={inert} />,
      },
    ],
  },
  {
    number: 9,
    label: 'A link that names no company we know',
    states: [
      {
        id: 'unknown',
        label: 'failed: no, malformed or unknown code',
        colour: CREDO,
        screen: <UnknownClient />,
      },
    ],
  },
  {
    number: 10,
    label: 'Saved: the header and the menu in white',
    states: [
      {
        id: 'filled',
        label: 'filled',
        colour: WHITE.colour,
        screen: settings(WHITE, { outcome: 'saved' }),
      },
    ],
  },
  {
    number: 11,
    label: 'The menu hidden to its icons',
    states: [
      {
        id: 'filled',
        label: 'filled: a PC’s strip',
        colour: WHITE_ICONS.colour,
        screen: settings(WHITE_ICONS, { outcome: 'saved' }, { shown: false }),
      },
    ],
  },
  {
    number: 12,
    label: 'Sign-in after six wrong passwords',
    states: [
      {
        id: 'failed',
        label: 'failed: a wait of 30 seconds',
        colour: FILLED.colour,
        screen: signIn('wait', ROOT, 30),
      },
    ],
  },
];
