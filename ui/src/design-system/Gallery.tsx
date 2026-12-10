import { Button, Collapse, Select, Text, TextInput, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { CREDO_COLOUR, type Language } from '@credo/shared';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Link, useLocation, useNavigate, type To } from 'react-router';
import { createI18n, LANGUAGE_NAMES } from '../i18n';
import { ENTRIES, GROUPS, slugOf, type Entry } from './entries';
import classes from './Gallery.module.css';
import { CredoMantine } from './CredoMantine';
import { PALETTES } from './palettes';
import { ContractPanel, contractOf } from './Contract';
import { Plate } from './Plate';

/** The gallery's own address: the page and what is below it. */
const BASE = '/48b74d079/gallery';

/** Where the browser remembers the gallery's theme; nothing outside the gallery reads it. */
const SAVED = 'credo-gallery-theme';

/** Where the browser remembers the language the samples are drawn in; nothing outside the gallery reads it. */
const SAVED_LANGUAGE = 'credo-gallery-language';

/** The samples' languages as the picker lists them, Vietnamese first: the staff read it. */
const LANGUAGES: readonly Language[] = ['vi', 'en'];

/** The app's own colour in the one spelling the palettes use, so a comparison and a return agree. */
const APP_COLOUR = CREDO_COLOUR.toLowerCase();

/** The gallery's themes: each stock palette by name, drawn from its shade 7, the app's own marked. */
const THEMES = PALETTES.map(({ name, shades }) => ({
  value: shades[7],
  key: name,
  label: `${name[0].toUpperCase()}${name.slice(1)}${shades[7] === APP_COLOUR ? ' · the app’s' : ''}`,
}));

/** The theme the browser remembers, if the gallery offers it; else the app's own colour. */
function remembered() {
  try {
    const saved = window.localStorage.getItem(SAVED);
    return THEMES.find(({ value }) => value === saved)?.value ?? APP_COLOUR;
  } catch {
    return APP_COLOUR;
  }
}

/** Remembers a theme where the browser lets it; where it does not, the choice lasts the visit. */
function remember(colour: string) {
  try {
    window.localStorage.setItem(SAVED, colour);
  } catch {
    // No storage: the gallery draws the same, and forgets the choice when it closes.
  }
}

/** Where the browser remembers which folds of the side list are closed; nothing outside the gallery reads it. */
const SAVED_FOLDS = 'credo-gallery-folds';

/** The folds the browser remembers as closed; none where it holds nothing usable. */
function rememberedFolds(): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(SAVED_FOLDS) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((key) => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Remembers the closed folds where the browser lets it; where it does not, they last the visit. */
function rememberFolds(folded: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(SAVED_FOLDS, JSON.stringify([...folded]));
  } catch {
    // No storage: the folds hold for the visit only.
  }
}

/** The language the browser remembers, if the gallery offers it; else Vietnamese. */
function rememberedLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(SAVED_LANGUAGE);
    return LANGUAGES.find((language) => language === saved) ?? 'vi';
  } catch {
    return 'vi';
  }
}

/** Remembers a language where the browser lets it; where it does not, the choice lasts the visit. */
function rememberLanguage(language: Language) {
  try {
    window.localStorage.setItem(SAVED_LANGUAGE, language);
  } catch {
    // No storage: the gallery draws the same, and forgets the choice when it closes.
  }
}

/** The address's keys: the colour theme by its palette's name, the sample language by its code. Both are always written. */
const THEME_KEY = 'theme';
const LANGUAGE_KEY = 'language';

/** The theme an address names: none where it has no key, the app's own colour where the key names no theme. */
function themeIn(params: URLSearchParams): string | undefined {
  const key = params.get(THEME_KEY);
  if (key === null) return undefined;
  return THEMES.find((theme) => theme.key === key)?.value ?? APP_COLOUR;
}

/** The language an address names: none where it has no key, Vietnamese where the key names no language. */
function languageIn(params: URLSearchParams): Language | undefined {
  const key = params.get(LANGUAGE_KEY);
  if (key === null) return undefined;
  return LANGUAGES.find((language) => language === key) ?? 'vi';
}

/** The address's search part, reduced to the gallery's keys, so a link to another part shows what this one shows. */
function keptSearch(search: string): string {
  const from = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const key of [LANGUAGE_KEY, THEME_KEY]) {
    const value = from.get(key);
    if (value !== null) kept.set(key, value);
  }
  const text = kept.toString();
  return text === '' ? '' : `?${text}`;
}

const pathOf = (entry: Entry) => `${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`;

/** Where a link to a part (and, where given, one of its pictures) goes, the gallery's keys kept. */
const toPart = (entry: Entry, search: string, picture?: string): To => ({
  pathname: pathOf(entry),
  search: keptSearch(search),
  hash: picture === undefined ? '' : `#${slugOf(picture)}`,
});

/** The part an address names: the bare address names the first, an address matching none names none. */
function partAt(pathname: string): Entry | undefined {
  const rest = pathname.slice(BASE.length).replace(/^\/|\/$/g, '');
  if (rest === '') return ENTRIES[0];
  return ENTRIES.find((entry) => pathOf(entry) === `${BASE}/${rest}`);
}

/** A description cut at its first sentence: the sentence, and what follows it (empty where the description is one sentence). */
export function sentenceOf(text: string) {
  const [, first, rest] = /^(.*?[.!?])\s+(\S[\s\S]*)$/.exec(text) ?? [text, text, ''];
  return { first, rest };
}

/** A part's description: its first sentence, and the whole of it behind a press of "More". */
function Description({ text }: { text: string }) {
  const [more, setMore] = useState(false);
  const { first, rest } = sentenceOf(text);
  return (
    <>
      <Text c="dimmed" inherit mb={rest === '' ? 18 : 4}>
        {more ? text : first}
      </Text>
      {rest !== '' && (
        <Button
          variant="subtle"
          size="compact-xs"
          mb={14}
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          {more ? 'Less' : 'More'}
        </Button>
      )}
    </>
  );
}

/** One part on the workbench: its states as plates on the stage, each named by a link to itself, and a right column with the Show switch, the states to pick, its name, description, what it takes and its props (or the parts a page is drawn from). */
export function Part({
  entry,
  language,
  colour,
  test,
}: {
  entry: Entry;
  language: Language;
  colour: string;
  test?: boolean;
}) {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const [alone, setAlone] = useState(false);
  // The picture an address names, by its slug: the one picked in "One at a time", and the one marked in "All".
  const named = entry.states.findIndex((state) => slugOf(state.name) === hash.slice(1));
  const at = Math.max(named, 0);
  const stage = useRef<HTMLDivElement>(null);
  // Ends the stage's holding of the named picture; a frame's document sends its events here through the portal.
  const settle = useRef<(() => void) | null>(null);
  const hear = () => settle.current?.();
  // An address that names a picture brings it into the stage's view, and again each time the stage's pictures change size
  // (the plates above it grow as their frames load), until the person scrolls, presses a key or touches; a new address
  // starts it again. A browser without the call (jsdom) leaves it.
  useEffect(() => {
    if (alone || named < 0) return;
    // The stage is drawn by the time an effect runs.
    const element = stage.current as HTMLDivElement;
    const slug = slugOf(entry.states[named].name);
    const bring = () =>
      element
        .querySelector(`[data-picture="${slug}"]`)
        ?.scrollIntoView?.({ block: 'center', inline: 'center' });
    bring();
    const watch = new ResizeObserver(bring);
    watch.observe(element);
    for (const child of element.querySelectorAll('[data-picture]')) watch.observe(child);
    const person = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    const stop = () => {
      watch.disconnect();
      for (const kind of person) window.removeEventListener(kind, stop);
    };
    for (const kind of person) window.addEventListener(kind, stop, { passive: true });
    settle.current = stop;
    return () => {
      stop();
      settle.current = null;
    };
  }, [alone, named, entry]);
  const shown = alone ? [entry.states[at]] : entry.states;
  const instead = ENTRIES.find(({ name }) => name === entry.instead);
  const contract = contractOf(entry.name);
  // A page's parts, each as its entry; the entries' test holds every name to one.
  const drawn = entry.drawnFrom?.flatMap((name) => ENTRIES.filter((part) => part.name === name));
  // One instance per pick, so a sample that says a word reads the dictionary a screen reads.
  const words = useMemo(() => createI18n(language), [language]);
  return (
    <article className={classes.part}>
      <div
        ref={stage}
        className={classes.stage}
        onWheelCapture={hear}
        onTouchStartCapture={hear}
        onKeyDownCapture={hear}
        onPointerDownCapture={hear}
      >
        <I18nextProvider i18n={words}>
          {shown.map((state) => (
            <Plate
              key={state.name}
              state={state}
              to={toPart(entry, search, state.name)}
              marked={slugOf(state.name) === hash.slice(1)}
              colour={colour}
              language={language}
              test={test}
              floor={entry.group === 'Pages' ? undefined : 0}
            />
          ))}
        </I18nextProvider>
      </div>
      <aside className={classes.side} aria-label="About this part">
        <div className={classes.controls}>
          {entry.states.length > 1 && (
            <section className={classes.sideSection}>
              <h3 className={classes.sideHead}>Show</h3>
              <Button.Group>
                <Button
                  size="xs"
                  fullWidth
                  variant={alone ? 'default' : 'filled'}
                  aria-pressed={!alone}
                  onClick={() => setAlone(false)}
                >
                  All
                </Button>
                <Button
                  size="xs"
                  fullWidth
                  variant={alone ? 'filled' : 'default'}
                  aria-pressed={alone}
                  onClick={() => setAlone(true)}
                >
                  One at a time
                </Button>
              </Button.Group>
              {alone && (
                <div className={classes.pick} role="group" aria-label="States">
                  {entry.states.map((state, index) => (
                    <button
                      key={state.name}
                      type="button"
                      className={classes.pickOne}
                      aria-pressed={index === at}
                      onClick={() => {
                        void navigate(
                          { search, hash: `#${slugOf(state.name)}` },
                          { replace: true },
                        );
                      }}
                    >
                      {state.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
        <Title order={2} fz={22} lh={1.2} mb={8}>
          {entry.name}
        </Title>
        <Description text={entry.description} />
        <section className={classes.sideSection}>
          <h3 className={classes.sideHead}>Use when</h3>
          <ul className={classes.useLines}>
            {entry.useWhen.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
        <section className={classes.sideSection}>
          <h3 className={classes.sideHead}>Don’t use when</h3>
          <ul className={classes.useLines}>
            {entry.dontUseWhen.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {instead && (
            <Text size="sm" mt={6}>
              Instead: <Link to={toPart(instead, search)}>{instead.name}</Link>
            </Text>
          )}
        </section>
        {entry.mustHave && (
          <section className={classes.sideSection}>
            <h3 className={classes.sideHead}>A new page of this kind must have</h3>
            <ul className={classes.useLines}>
              {entry.mustHave.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}
        {contract && <ContractPanel contract={contract} built={!entry.toCome} />}
        {drawn !== undefined && (
          <section className={classes.sideSection}>
            <h3 className={classes.sideHead}>Drawn from</h3>
            <code className={classes.props}>
              {drawn.map((part, at) => (
                <Fragment key={part.name}>
                  {at > 0 && ' · '}
                  <Link to={toPart(part, search)}>{part.name}</Link>
                </Fragment>
              ))}
            </code>
          </section>
        )}
        {drawn === undefined && entry.props !== undefined && (
          <section className={classes.sideSection}>
            <h3 className={classes.sideHead}>{entry.propsHeading ?? 'Props'}</h3>
            <code className={classes.props}>{entry.props}</code>
          </section>
        )}
      </aside>
    </article>
  );
}

/** A small square of a theme's colour, drawn before its name; the name says it, so it is hidden from a reader. */
function Swatch({ colour }: { colour: string | undefined }) {
  return <span className={classes.swatch} style={{ background: colour }} aria-hidden="true" />;
}

/** The words typed in the search box, lower case. */
const wordsOf = (typed: string) => typed.toLowerCase().split(/\s+/).filter(Boolean);

/** The lines of a part that the search reads beyond its name, kind and states: its words, its use lines, its props and its contract's lines. */
function linesOf(part: Entry): string[] {
  const contract = contractOf(part.name);
  return [
    part.description,
    ...part.useWhen,
    ...part.dontUseWhen,
    ...(part.mustHave ?? []),
    part.props ?? part.drawnFrom?.join(' · ') ?? '',
    ...(contract === undefined
      ? []
      : [
          ...contract.takes.map(({ prop, is, line }) => `${prop} (${is}): ${line}`),
          ...contract.decides.map(({ what }) => what),
          ...contract.fixes,
          contract.serves,
        ]),
  ];
}

/** Whether a part holds every word, case ignored, in its name, kind, description, one state's name, its use lines, its props or its contract's lines. */
function holds(part: Entry, words: readonly string[]) {
  const text = [
    part.name,
    part.kind ?? '',
    ...part.states.map(({ name }) => name),
    ...linesOf(part),
  ]
    .join('\n')
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

/** How many characters of a line are kept on each side of a hit. */
const AROUND = 28;

/** The words around the first hit of a typed word in a part's lines, with an ellipsis where the line goes on; nothing where only the name, kind or a state holds the word. */
function around(part: Entry, words: readonly string[]): string | undefined {
  const lines = linesOf(part).map((line) => line.replace(/\s+/g, ' '));
  for (const word of words) {
    for (const line of lines) {
      const at = line.toLowerCase().indexOf(word);
      if (at < 0) continue;
      const from = Math.max(0, at - AROUND);
      const to = Math.min(line.length, at + word.length + AROUND);
      return `${from > 0 ? '…' : ''}${line.slice(from, to).trim()}${to < line.length ? '…' : ''}`;
    }
  }
  return undefined;
}

/** The parts of a group in the list's order: those with no kind first, then each kind A to Z, a kind's parts A to Z. */
function listed(parts: readonly Entry[]): { kind: string | undefined; parts: Entry[] }[] {
  const byName = (a: string, b: string) => a.localeCompare(b);
  const named = [...new Set(parts.flatMap((part) => (part.kind === undefined ? [] : [part.kind])))];
  const kinds = [
    ...(parts.some((part) => part.kind === undefined) ? [undefined] : []),
    ...named.sort(byName),
  ];
  return kinds.map((kind) => ({
    kind,
    parts: parts.filter((part) => part.kind === kind).sort((a, b) => byName(a.name, b.name)),
  }));
}

/** The line under a match in the list: the words around the first hit, muted; none where only the name holds it. */
function HitLine({ words, part }: { words: readonly string[]; part: Entry }) {
  const line = around(part, words);
  return line === undefined ? null : <div className={classes.hit}>{line}</div>;
}

/** A label that folds and unfolds what sits under it: a group's heading with its count, or a kind's line; whether it is open is kept by the gallery, so hiding the list forgets no fold. */
function Fold({
  label,
  count,
  open,
  onToggle,
  children,
}: {
  label: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const toggle = (
    <button type="button" className={classes.fold} aria-expanded={open} onClick={onToggle}>
      <IconChevronRight className={classes.chevron} data-open={open} size={12} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <section aria-label={label} className={count === undefined ? classes.kind : undefined}>
      {count === undefined ? (
        <div className={classes.kindHead}>{toggle}</div>
      ) : (
        <div className={classes.groupHead}>
          <Title order={2} fz={13}>
            {toggle}
          </Title>
          <Text span inherit fz={12}>
            {count}
          </Text>
        </div>
      )}
      <Collapse expanded={open} transitionDuration={0} keepMounted={false}>
        {children}
      </Collapse>
    </section>
  );
}

/** The design system's parts as a workbench: a list by level and kind that folds and hides, one part at a time, light whatever the device asks, in a colour theme of the viewer's choosing. */
export function Gallery({
  test,
}: {
  /** Tests set Mantine's test mode: jsdom has no layout, so in the default mode a dropdown reads
   * its field as out of sight and hides itself. */
  test?: boolean;
}) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const entry = partAt(pathname);
  const [listShown, setListShown] = useState(true);
  // Where the stylesheet's `.details` query holds, it folds the right column unless this is set; elsewhere the column always shows.
  const [detailsShown, setDetailsShown] = useState(false);
  // The folds closed, by group, or by group and kind: kept here, outside the list a hide unmounts.
  const [folded, setFolded] = useState<ReadonlySet<string>>(rememberedFolds);
  const holdsOpen = (key: string) =>
    entry !== undefined && (key === entry.group || key === `${entry.group}/${entry.kind}`);
  const fold = (key: string) => ({
    // While words are typed every match shows, whatever the folds; the group and kind holding the open part never fold shut.
    open: searching || holdsOpen(key) || !folded.has(key),
    onToggle: () =>
      setFolded((was) => {
        const next = new Set(was);
        if (!next.delete(key)) next.add(key);
        rememberFolds(next);
        return next;
      }),
  });
  const [typed, setTyped] = useState('');
  const words = wordsOf(typed);
  const searching = words.length > 0;
  const kept = ENTRIES.filter((part) => holds(part, words));
  const nav = useRef<HTMLElement>(null);
  // The open part's link is brought into the list's view; a browser without the call (jsdom) leaves it.
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [entry, listShown, typed]);
  const params = new URLSearchParams(search);
  const [savedColour, setSavedColour] = useState<string>(remembered);
  const [savedLanguage, setSavedLanguage] = useState<Language>(rememberedLanguage);
  // The address is read first, then the browser's memory.
  const colour = themeIn(params) ?? savedColour;
  const language = languageIn(params) ?? savedLanguage;
  // Both keys written with what is shown, defaults included; a replace, so Back does not walk through picks.
  const write = (shown: { colour: string; language: Language }) => {
    const next = new URLSearchParams(search);
    next.set(LANGUAGE_KEY, shown.language);
    THEMES.filter(({ value }) => value === shown.colour).forEach(({ key }) =>
      next.set(THEME_KEY, key),
    );
    const text = next.toString();
    if (text !== params.toString()) {
      void navigate({ pathname, search: `?${text}`, hash }, { replace: true });
    }
  };
  // An address always names the language and colours on screen: on open, a bare or half-written one is completed.
  useEffect(() => {
    write({ colour, language });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- write reads this render's address.
  }, [colour, language, search]);
  // The picker offers only these, so the one that matches is the pick.
  const choose = (next: string) =>
    THEMES.filter(({ value }) => value === next).forEach(({ value }) => {
      setSavedColour(value);
      remember(value);
      write({ colour: value, language });
    });
  const chooseLanguage = (next: string) =>
    LANGUAGES.filter((each) => each === next).forEach((picked) => {
      setSavedLanguage(picked);
      rememberLanguage(picked);
      write({ colour, language: picked });
    });
  const link = (part: Entry) => (
    <Fragment key={part.name}>
      <Link
        className={classes.link}
        to={toPart(part, search)}
        aria-current={part === entry ? 'page' : undefined}
      >
        {part.name}
      </Link>
      {searching && <HitLine words={words} part={part} />}
    </Fragment>
  );
  return (
    <CredoMantine colour={colour} language={language} test={test}>
      <title>Credo: the design system’s gallery</title>
      <meta name="robots" content="noindex" />
      <div className={classes.root} data-details={detailsShown ? 'open' : 'folded'}>
        <header className={classes.top}>
          <Button
            size="compact-xs"
            variant="outline"
            color="white"
            aria-expanded={listShown}
            onClick={() => setListShown(!listShown)}
          >
            {listShown ? 'Hide the list' : 'Show the list'}
          </Button>
          <Title order={1} fz={14}>
            Design system
          </Title>
          {entry !== undefined && (
            <span className={classes.crumb}>
              <span>
                {[entry.group, ...(entry.kind === undefined ? [] : [entry.kind])].join(' / ')} /
              </span>{' '}
              <b>{entry.name}</b>
            </span>
          )}
          <div className={classes.pickers}>
            <Select
              size="xs"
              className={classes.pickColour}
              classNames={{ label: classes.pickLabel }}
              label="Colour theme"
              data={THEMES}
              value={colour}
              allowDeselect={false}
              onOptionSubmit={choose}
              leftSection={<Swatch colour={colour} />}
              renderOption={({ option }) => (
                <span className={classes.option}>
                  <Swatch colour={option.value} />
                  {option.label}
                </span>
              )}
            />
            <Select
              size="xs"
              className={classes.pickLanguage}
              classNames={{ label: classes.pickLabel }}
              label="Sample language"
              data={LANGUAGES.map((each) => ({ value: each, label: LANGUAGE_NAMES[each] }))}
              value={language}
              allowDeselect={false}
              onOptionSubmit={chooseLanguage}
            />
          </div>
          {entry !== undefined && (
            <span className={classes.details}>
              <Button
                size="compact-xs"
                variant="outline"
                color="white"
                aria-expanded={detailsShown}
                onClick={() => setDetailsShown(!detailsShown)}
              >
                {detailsShown ? 'Hide the details' : 'Show the details'}
              </Button>
            </span>
          )}
        </header>
        <div className={classes.wrap}>
          {listShown && (
            <nav ref={nav} className={classes.list} aria-label="Parts">
              <div className={classes.search}>
                <TextInput
                  size="xs"
                  label="Search the parts"
                  value={typed}
                  onChange={(event) => setTyped(event.currentTarget.value)}
                />
              </div>
              {kept.length === 0 && (
                <div role="status" className={classes.none}>
                  <Text size="xs" c="dimmed">
                    No part matches
                  </Text>
                  <Text size="xs" c="dimmed">
                    The parts are named and described in English: try the English word.
                  </Text>
                </div>
              )}
              {GROUPS.map((group) => {
                const parts = kept.filter((each) => each.group === group);
                if (parts.length === 0) return null;
                return (
                  <Fold key={group} label={group} count={parts.length} {...fold(group)}>
                    {listed(parts).map(({ kind, parts: inKind }) => {
                      const links = inKind.map(link);
                      return kind === undefined ? (
                        <Fragment key="">{links}</Fragment>
                      ) : (
                        <Fold key={kind} label={kind} {...fold(`${group}/${kind}`)}>
                          {links}
                        </Fold>
                      );
                    })}
                  </Fold>
                );
              })}
            </nav>
          )}
          {entry === undefined ? (
            <div className={classes.part}>
              <div className={classes.stage} role="status">
                <Text>No part has this address. Pick one from the list.</Text>
              </div>
            </div>
          ) : (
            <Part key={entry.name} entry={entry} language={language} colour={colour} test={test} />
          )}
        </div>
      </div>
    </CredoMantine>
  );
}
