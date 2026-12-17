import { Drawer } from '@mantine/core';
import { IconFilter2 } from '@tabler/icons-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { BottomSheet } from '../atoms/BottomSheet';
import { SearchRow } from '../atoms/SearchRow';
import { deptColour } from '../../design-system/cssVariables';
import { TYPE } from '../../design-system/tokens';
import classes from './FilterDrawer.module.css';
import { useIconSizes } from '../../iconSizes';

// One choice of a filter: its key and its words, and, for a department, `slot` its colour slot (the pill then draws a dot in the colour of its name's words and avatars, `--credo-dept-<slot>`).
export type FilterChoice = { value: string; label: string; slot?: number };

// One filter of the drawer: its key, its name, its choices, the key of the choice applied now, and the key "Clear filters" sets it back to (none: that filter is a view, and the clear leaves it).
export type FilterGroup = {
  key: string;
  label: string;
  choices: FilterChoice[];
  chosen: string;
  reset?: string;
};

// What the screen says in words: the button's, the drawer's title, the foot's clear, the main act (given the count it shows) and the close's name.
type FilterWords = {
  button: string;
  title: string;
  clear: string;
  show: (count: number) => string;
  none: string;
  close: string;
};

/** A phone list’s filters as one button and the drawer it opens from the bottom: the button (a three-line filter icon at 16 and its words at 15, 44 px, in the brand’s tint and line with the number of filters set in a small brand-coloured count (12) beside its words while any is set), and, given `lead` (the list’s search box), the row’s start: the box takes the row’s width and the button sits at its end (`| box button |`), both 44 px. The drawer has a grab handle, its title with a close, then one section a filter, each its name (small, grey, 14 at 600) over its choices as chips that wrap (44 px, one chosen at a time, the chosen one filled with the company’s colour, its words in the ink that colour takes; a department’s chip begins with a dot of its colour, the department words’ and the avatars’), and a foot that stays while the sections scroll: “Clear filters” (puts every filter that has a `reset` back to it) and the main act “Show N”, N the live count `countOf` gives the draft (where the draft keeps nobody it reads `none` and is disabled, since it would lead to an empty list). The choices are a draft until the main act applies them (`onApply`, with the key chosen of each filter) and closes the drawer; the close, a press outside, Escape and a pull down on the handle close it and drop the draft. It holds the draft and nothing else: the screen says what is chosen and what applying does. */
export function FilterDrawer({
  words,
  groups,
  set,
  lead,
  countOf,
  onApply,
}: {
  words: FilterWords;
  groups: FilterGroup[];
  /** How many filters are set now (a view that is only a default does not count). */
  set: number;
  /** What stands before the button in its row and takes the room left: the list’s search box. */
  lead?: ReactNode;
  /** How many records the filters of a draft keep. */
  countOf: (draft: Record<string, string>) => number;
  onApply: (draft: Record<string, string>) => void;
}) {
  const [opened, setOpened] = useState(false);
  const icons = useIconSizes();
  return (
    <>
      <SearchRow
        end={
          <button
            type="button"
            className={set > 0 ? `${classes.button} ${classes.set}` : classes.button}
            style={{ fontSize: TYPE.filterButton.size, fontWeight: TYPE.filterButton.fw }}
            aria-haspopup="dialog"
            data-set={set > 0}
            onClick={() => setOpened(true)}
          >
            <IconFilter2 size={icons.inline} aria-hidden />
            {words.button}
            {set > 0 && (
              <span className={classes.number} data-count>
                {set}
              </span>
            )}
          </button>
        }
      >
        {lead}
      </SearchRow>
      <BottomSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={words.title}
        closeLabel={words.close}
      >
        <Draft
          words={words}
          groups={groups}
          countOf={countOf}
          onApply={(draft) => {
            onApply(draft);
            setOpened(false);
          }}
        />
      </BottomSheet>
    </>
  );
}

/** The drawer's sections and foot, mounted each time it opens, so a draft always starts from what is applied. */
function Draft({
  words,
  groups,
  countOf,
  onApply,
}: {
  words: FilterWords;
  groups: FilterGroup[];
  countOf: (draft: Record<string, string>) => number;
  onApply: (draft: Record<string, string>) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map(({ key, chosen }) => [key, chosen])),
  );
  const kept = countOf(draft);
  return (
    <>
      <Drawer.Body className={classes.body}>
        {groups.map(({ key, label, choices }) => (
          <section key={key} className={classes.section}>
            <h3 id={`${id}-${key}`} className={classes.name}>
              {label}
            </h3>
            <div role="radiogroup" aria-labelledby={`${id}-${key}`} className={classes.choices}>
              {choices.map(({ value, label: text, slot }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={draft[key] === value}
                  className={
                    draft[key] === value ? `${classes.choice} ${classes.chosen}` : classes.choice
                  }
                  onClick={() => setDraft({ ...draft, [key]: value })}
                >
                  {slot !== undefined && (
                    <span
                      className={classes.dot}
                      style={
                        {
                          '--dot': deptColour(slot),
                        } as CSSProperties
                      }
                      aria-hidden
                    />
                  )}
                  {text}
                </button>
              ))}
            </div>
          </section>
        ))}
      </Drawer.Body>
      <div className={classes.foot}>
        <button
          type="button"
          className={classes.clear}
          onClick={() =>
            setDraft({
              ...draft,
              ...Object.fromEntries(
                groups.flatMap(({ key, reset }) => (reset === undefined ? [] : [[key, reset]])),
              ),
            })
          }
        >
          {words.clear}
        </button>
        <button
          type="button"
          className={classes.apply}
          disabled={kept === 0}
          onClick={() => onApply(draft)}
        >
          {kept === 0 ? words.none : words.show(kept)}
        </button>
      </div>
    </>
  );
}
