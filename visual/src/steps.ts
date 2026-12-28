import { computeAccessibleName } from 'dom-accessibility-api';
import type { DemoFile } from '@credo/ui/import-demo';
import type { Step } from './walks';

/** What a scene waits for, in ms: the longest for a step's element, how long the page must stand
 * still after a step, and the longest it is waited on for that. Tests shorten them. */
export type Limits = { findFor: number; stillFor: number; stillAtMost: number };
export const LIMITS: Limits = { findFor: 3000, stillFor: 40, stillAtMost: 3000 };
export const LOOK_EVERY = 15;

/** The longest a scene's steps can take: the first settle, then for each step its find and its settle. */
export const sceneBudget = (steps: readonly Step[], { findFor, stillAtMost }: Limits) =>
  stillAtMost + steps.length * (findFor + stillAtMost);

/** A step as an error and a stuck scene name it: its place in the scene and what it was. */
export const stepLabel = (index: number, step: Step) =>
  `step ${index + 1} (${JSON.stringify(step)})`;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
/** A field's name less the star a required one carries. */
const plain = (text: string) => squash(text).replace(/\s*\*$/, '');
/** An element's name, as the page's words give it; a file field's input is drawn hidden behind its box, and is named all the same. */
const nameOf = (element: Element) =>
  plain(computeAccessibleName(element, { hidden: element.matches('input[type=file]') }));

/** A step that could not be done, with its place in the scene and what it was. */
export class StepError extends Error {
  constructor(index: number, step: Step, reason: string) {
    super(`${stepLabel(index, step)}: ${reason}`);
  }
}

/** The words a key of the dictionary stands for, `{{name}}` filled; a key with none stops the scene. */
function wordsFor(
  dictionary: unknown,
  key: string,
  fill: Record<string, string> | undefined = undefined,
) {
  const found = key.split('.').reduce<unknown>((at, part) => (at as never)?.[part], dictionary);
  if (typeof found !== 'string') throw new Error(`the dictionary holds no words "${key}"`);
  return found.replace(/\{\{(\w+)\}\}/g, (_all, name: string) => fill?.[name] ?? '');
}

const PRESSED = 'button, a[href], input[type=radio], input[type=checkbox]';
/** What a step sees: a heading, an alert, a status, a cell, a submit button or a box's own error line. */
const SEEN =
  'h1, h2, h3, h4, h5, h6, [role=heading], [role=alert], [role=status], td, [role=cell], button[type=submit], .mantine-InputWrapper-error';
const FILE = 'input[type=file]';
/** A drop-down is Mantine's `Select`: a box that opens a list of options when it is pressed. */
const SELECT = 'input[role=combobox]';
const TYPED = 'input:not([type=radio]):not([type=checkbox]):not([type=hidden]), textarea';

/** What a step acts on, and what it is called when none is found. */
function target(
  step: Step,
  dictionary: unknown,
): { selector: string; name: string; within: string | undefined; kind: string } {
  if ('press' in step) {
    const fill = { ...step.with };
    for (const [name, key] of Object.entries(step.keys ?? {})) {
      fill[name] = wordsFor(dictionary, key);
    }
    return {
      selector: step.link ? 'a[href]' : PRESSED,
      name: (step.text ? step.press : wordsFor(dictionary, step.press, fill)) + (step.after ?? ''),
      within: step.within === undefined ? undefined : wordsFor(dictionary, step.within),
      kind: 'button, link or choice',
    };
  }
  if ('see' in step) {
    return {
      selector: SEEN,
      name: step.text ? step.see : wordsFor(dictionary, step.see, step.with),
      within: undefined,
      kind: 'heading, alert, status or cell',
    };
  }
  if ('wait' in step) {
    return {
      selector: PRESSED,
      name: wordsFor(dictionary, step.wait),
      within: undefined,
      kind: 'button, link or choice',
    };
  }
  if ('fill' in step) {
    return {
      selector: TYPED,
      name: wordsFor(dictionary, step.fill, step.with),
      within: undefined,
      kind: 'field',
    };
  }
  if ('attach' in step) {
    return {
      selector: FILE,
      name: wordsFor(dictionary, step.attach),
      within: undefined,
      kind: 'file field',
    };
  }
  return {
    selector: SELECT,
    name: wordsFor(dictionary, step.choose),
    within: undefined,
    kind: 'list',
  };
}

/** The element a step names, once the page shows it; null until then. */
function find(body: HTMLElement, { selector, name, within }: ReturnType<typeof target>) {
  // A person at an open dialog acts inside it: the page behind has controls of the same names.
  const open = body.querySelector<HTMLElement>('[role=dialog]');
  const scopes =
    within === undefined
      ? [open ?? body]
      : [...body.querySelectorAll<HTMLElement>('[role=radiogroup], [role=group]')].filter((group) =>
          nameOf(group).includes(within),
        );
  const inScopes = scopes.flatMap((scope) => [...scope.querySelectorAll<HTMLElement>(selector)]);
  return (
    inScopes.find(
      (element) => (selector === SEEN ? squash(element.textContent) : nameOf(element)) === name,
    ) ?? null
  );
}

/** Sets what a field holds as a person's typing does, so the page's own handler sees it. */
function setValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const view = element.ownerDocument.defaultView!;
  const prototype =
    element.localName === 'textarea'
      ? view.HTMLTextAreaElement.prototype
      : view.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
  element.dispatchEvent(new view.Event('input', { bubbles: true }));
}

/** Puts a file in a file field as choosing it does: the field's files, then its `change`. */
function attach(element: HTMLInputElement, file: File) {
  Object.defineProperty(element, 'files', { value: [file], configurable: true });
  element.dispatchEvent(new element.ownerDocument.defaultView!.Event('change', { bubbles: true }));
}

/**
 * Waits until the page has gone `stillFor` ms with no change, or `stillAtMost` in all. The stillness is
 * counted in looks, not in the clock alone: a machine busy for longer than `stillFor` would else read as
 * a page standing still, when the page's own work (a list narrowing to what was typed) is only waiting its turn,
 * and the next step would press on a row that is about to leave.
 */
async function stillPage(body: HTMLElement, { stillFor, stillAtMost }: Limits) {
  const view = body.ownerDocument.defaultView!;
  let changed = Date.now();
  let looks = 0;
  const watcher = new view.MutationObserver(() => {
    changed = Date.now();
    looks = 0;
  });
  watcher.observe(body.ownerDocument, { subtree: true, childList: true, attributes: true });
  const began = Date.now();
  try {
    while (
      (Date.now() - changed < stillFor || looks < Math.ceil(stillFor / LOOK_EVERY)) &&
      Date.now() - began < stillAtMost
    ) {
      await sleep(LOOK_EVERY);
      looks += 1;
    }
  } finally {
    watcher.disconnect();
  }
}

/**
 * Does a scene's steps on the page `body` belongs to, as a person would, each once the page shows
 * what it names and, where the next could meet what it changed, settles after it. The page is let settle first, so the first step meets the
 * app booted. A step that finds nothing within `findFor` ms throws a `StepError` naming it.
 *
 * @param dictionary the words of the language the scene is drawn in
 * @param files the data set's staff file a step attaches, by its name, in that language
 */
export async function runSteps(
  body: HTMLElement,
  steps: readonly Step[],
  dictionary: unknown,
  limits: Limits = LIMITS,
  files: (which: DemoFile) => Promise<File> = () => Promise.reject(new Error('no file to attach')),
  onStep: (index: number) => void = () => undefined,
) {
  await stillPage(body, limits);
  for (const [index, step] of steps.entries()) {
    onStep(index);
    const fail = (reason: string) => new StepError(index, step, reason);
    let aim: ReturnType<typeof target>;
    try {
      aim = target(step, dictionary);
    } catch (error) {
      throw fail((error as Error).message);
    }
    // A control that moved into a menu on this screen is let come by its press first.
    if ('via' in step && step.via !== undefined && !find(body, aim)) {
      const opener = find(body, target({ press: step.via }, dictionary));
      if (opener) {
        opener.click();
        await stillPage(body, limits);
      }
    }
    const began = Date.now();
    // A press may name the control that stands in its place (a phone's dock): looked for while the first is not there.
    const instead =
      'press' in step && step.or !== undefined
        ? target({ press: step.or, link: step.link }, dictionary)
        : null;
    const look = () => find(body, aim) ?? (instead ? find(body, instead) : null);
    let element = look();
    while (!element && Date.now() - began < limits.findFor) {
      await sleep(LOOK_EVERY);
      element = look();
    }
    if (!element) throw fail(`found no ${aim.kind} named “${aim.name}”`);
    if ('see' in step || 'wait' in step) {
      // Found is all it asks: the wait above is the step.
    } else if ('press' in step) element.click();
    else if ('fill' in step) setValue(element as HTMLInputElement, step.text);
    else if ('attach' in step) attach(element as HTMLInputElement, await files(step.file));
    else {
      // As a person does: the box is pressed, then the option in the list it opened.
      element.click();
      const list = () => {
        const id = element.getAttribute('aria-controls');
        return id ? body.ownerDocument.getElementById(id) : null;
      };
      // An option is its name, and may carry a grey line after it (a record picker's): it is found by the name whole or the name followed by that line.
      const optionFor = () =>
        [...(list()?.querySelectorAll<HTMLElement>('[role=option]') ?? [])].find((candidate) => {
          const text = squash(candidate.textContent);
          return text === step.option || text.startsWith(`${step.option} `);
        });
      const waitFrom = Date.now();
      let option = optionFor();
      while (!option && Date.now() - waitFrom < limits.findFor) {
        await sleep(LOOK_EVERY);
        option = optionFor();
      }
      if (!option) throw fail(`the list holds no option “${step.option}”`);
      option.click();
    }
    // The page is let settle where the next step could meet what this one changed (a stale button),
    // and after the last, before the words are read. A look and a field's typing before another
    // field change nothing the next step grabs.
    const next = steps[index + 1];
    const quiet =
      'see' in step || 'wait' in step || ('fill' in step && next !== undefined && 'fill' in next);
    if (!quiet || next === undefined) await stillPage(body, limits);
  }
}
