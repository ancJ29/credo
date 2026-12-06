import { Button, Collapse, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { CREDO_COLOUR, WIDTHS, type Language } from '@credo/shared';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { createI18n, LANGUAGE_NAMES } from '../i18n';
import { Viewport } from '../mock/Frame';
import { ENTRIES, GROUPS, slugOf, type Entry } from './entries';
import classes from './Gallery.module.css';
import { CredoMantine } from './CredoMantine';
import { PALETTES } from './palettes';
import { ContractPanel, contractOf } from './Contract';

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

const pathOf = (entry: Entry) => `${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`;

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

/** One part on the workbench: its states as plates on the stage, and a right column with its name, description, what it takes and its props (or the parts a page is drawn from), the Show switch, the states to pick and the theme and language pickers. */
export function Part({
  entry,
  picker,
  language,
  colour,
  test,
}: {
  entry: Entry;
  picker: ReactNode;
  language: Language;
  colour: string;
  test?: boolean;
}) {
  const [alone, setAlone] = useState(false);
  const [at, setAt] = useState(0);
  const shown = alone ? [entry.states[at]] : entry.states;
  const instead = ENTRIES.find(({ name }) => name === entry.instead);
  const contract = contractOf(entry.name);
  // A page's parts, each as its entry; the entries' test holds every name to one.
  const drawn = entry.drawnFrom?.flatMap((name) => ENTRIES.filter((part) => part.name === name));
  // One instance per pick, so a sample that says a word reads the dictionary a screen reads.
  const words = useMemo(() => createI18n(language), [language]);
  return (
    <article className={classes.part}>
      <div className={classes.stage}>
        <I18nextProvider i18n={words}>
          {shown.map((state) => (
            <figure key={state.name} aria-label={state.name} className={classes.plate}>
              <div className={classes.sample}>
                {state.phone || state.tablet || state.pc ? (
                  <Viewport
                    title={`${state.name}, at the ${state.phone ? 'phone’s' : state.tablet ? 'tablet’s' : 'PC’s'} width`}
                    colour={colour}
                    language={language}
                    scheme="light"
                    width={state.phone ? WIDTHS.phone : state.tablet ? WIDTHS.tablet : WIDTHS.pc}
                    test={test}
                  >
                    {state.node}
                  </Viewport>
                ) : (
                  state.node
                )}
              </div>
              <figcaption className={classes.plateName}>{state.name}</figcaption>
            </figure>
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
                      onClick={() => setAt(index)}
                    >
                      {state.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
          <section className={classes.sideSection}>{picker}</section>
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
              Instead: <Link to={pathOf(instead)}>{instead.name}</Link>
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
                  <Link to={pathOf(part)}>{part.name}</Link>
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
  const { pathname } = useLocation();
  const entry = partAt(pathname);
  const [listShown, setListShown] = useState(true);
  // The folds closed, by group, or by group and kind: kept here, outside the list a hide unmounts.
  const [folded, setFolded] = useState<ReadonlySet<string>>(rememberedFolds);
  const fold = (key: string) => ({
    // While words are typed every match shows, whatever the folds.
    open: searching || !folded.has(key),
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
  const [colour, setColour] = useState<string>(remembered);
  const choose = (next: string) => {
    setColour(next);
    remember(next);
  };
  const [language, setLanguage] = useState<Language>(rememberedLanguage);
  // The picker offers only these, so the one that matches is the pick.
  const chooseLanguage = (next: string) =>
    LANGUAGES.filter((each) => each === next).forEach((picked) => {
      setLanguage(picked);
      rememberLanguage(picked);
    });
  const link = (part: Entry) => (
    <Fragment key={part.name}>
      <Link
        className={classes.link}
        to={pathOf(part)}
        aria-current={part === entry ? 'page' : undefined}
      >
        {part.name}
      </Link>
      {searching && <HitLine words={words} part={part} />}
    </Fragment>
  );
  const picker = (
    <Stack gap="xs">
      <Select
        size="xs"
        label="Colour theme"
        data={THEMES}
        value={colour}
        allowDeselect={false}
        onOptionSubmit={choose}
      />
      <Select
        size="xs"
        label="Sample language"
        data={LANGUAGES.map((each) => ({ value: each, label: LANGUAGE_NAMES[each] }))}
        value={language}
        allowDeselect={false}
        onOptionSubmit={chooseLanguage}
      />
    </Stack>
  );
  return (
    <CredoMantine colour={colour} test={test}>
      <title>Credo: the design system’s gallery</title>
      <meta name="robots" content="noindex" />
      <div className={classes.root}>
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
              <div className={classes.side}>{picker}</div>
            </div>
          ) : (
            <Part
              key={entry.name}
              entry={entry}
              picker={picker}
              language={language}
              colour={colour}
              test={test}
            />
          )}
        </div>
      </div>
    </CredoMantine>
  );
}
