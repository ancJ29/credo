import type { Dictionary } from '../i18n/en';

/** The group of a page's words: `landing.<id>` in both dictionaries. */
type PageId = keyof Dictionary['landing'];

/**
 * A section of a page, each naming the keys of its page's words it reads (`landing.<id>.<key>`), in
 * the order it draws them. A new kind joins this set only when a page needs it.
 */
export type Section =
  | { kind: 'hero'; badge: string; title: string; lead: string; cta: string }
  | { kind: 'cards'; title: string; items: readonly string[] }
  | { kind: 'steps'; title: string; items: readonly { title: string; text: string }[] }
  | { kind: 'band'; text: string }
  | {
      kind: 'howto';
      title: string;
      lead: string;
      items: readonly string[];
      /** The app's own word for the button the last line names: a dictionary path, read as `{{button}}`. */
      button: string;
    }
  | { kind: 'contact'; title: string; text: string; cta: string };

/** One page of the landing: its words' group, its slug (`''` for the first), the keys of its head, its header and its footer, and its sections in order. */
export type LandingPage = {
  id: PageId;
  slug: string;
  title: string;
  description: string;
  signIn: string;
  signUp: string;
  sections: readonly Section[];
};

/** Every page of the landing, the first first. */
export const LANDING_PAGES: readonly LandingPage[] = [
  {
    id: 'home',
    slug: '',
    title: 'title',
    description: 'heroLead',
    signIn: 'signIn',
    signUp: 'signUp',
    sections: [
      { kind: 'hero', badge: 'badge', title: 'heroTitle', lead: 'heroLead', cta: 'signUp' },
      { kind: 'cards', title: 'cardsTitle', items: ['card1', 'card2', 'card3', 'card4'] },
      {
        kind: 'steps',
        title: 'stepsTitle',
        items: [
          { title: 'step1Title', text: 'step1Text' },
          { title: 'step2Title', text: 'step2Text' },
          { title: 'step3Title', text: 'step3Text' },
          { title: 'step4Title', text: 'step4Text' },
        ],
      },
      { kind: 'band', text: 'band' },
      {
        kind: 'howto',
        title: 'howtoTitle',
        lead: 'howtoLead',
        items: ['howto1', 'howto2', 'howto3'],
        button: 'myDeliveries.send',
      },
      { kind: 'contact', title: 'contactTitle', text: 'contactText', cta: 'signUp' },
    ],
  },
];
