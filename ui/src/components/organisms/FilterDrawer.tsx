import { Drawer, Select } from '@mantine/core';
import { IconFilter2 } from '@tabler/icons-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { BottomSheet } from '../atoms/BottomSheet';
import { SearchRow } from '../atoms/SearchRow';
import { deptColour, TYPE } from '../../design-system/tokens';
import classes from './FilterDrawer.module.css';
import { useIconSizes } from '../../iconSizes';

// One choice of a filter: its key and its words, and, for a department, `slot` its colour slot (the pill then draws a dot in the colour of its name's words and avatars, `--credo-dept-<slot>`).
export type FilterChoice = { value: string; label: string; slot?: number };

// One filter of the drawer: its key, its name, its choices, the key of the choice applied now, and the key "Clear filters" sets it back to (none: that filter is a view, and the clear leaves it). A `multi` filter lets several choices be on at once: its `chosen` and its draft are their keys joined by a comma (none is ''), the choice whose key is '' ("All") clears them, and a press on another toggles it. Its `kind` says how its section is drawn.
type BaseGroup = {
  key: string;
  label: string;
  choices: FilterChoice[];
  chosen: string;
  reset?: string;
  multi?: boolean;
  /** The choices where they depend on what else the draft holds, in place of `choices`; none draws no section. */
  choicesFor?: (draft: Record<string, string>) => FilterChoice[];
};
export type FilterGroup = BaseGroup &
  (
    | { kind?: undefined }
    // A searchable select in place of the chips: the choices of a long list, "All" first.
    | { kind: 'select' }
    // The chips, each the range of days it names (`day..to`, both `YYYY-MM-DD`, "All" ('') being no range), and under them the range box `box` draws, given the draft and what sets it: the screen's own, a part the components never import.
    | { kind: 'range'; box: (draft: string, change: (draft: string) => void) => ReactNode }
  );

// What the screen says in words: the button's, the drawer's title, the foot's clear, the main act (given the count it shows) and the close's name.
type FilterWords = {
  button: string;
  title: string;
  clear: string;
  show: (count: number) => string;
  none: string;
  close: string;
};

/** A `select` section's box: what it is named by, its title, its choices and what is on. */
type SelectBox = (box: {
  labelledBy: string;
  title: string;
  choices: FilterChoice[];
  value: string;
  onChange: (value: string) => void;
}) => ReactNode;

/** The box where the screen gives none. */
const PlainSelect: SelectBox = ({ labelledBy, choices, value, onChange }) => (
  <Select
    aria-labelledby={labelledBy}
    searchable
    allowDeselect={false}
    data={choices}
    value={value}
    onChange={(next) => onChange(next as string)}
  />
);

/** See its gallery entry. */
export function FilterDrawer({
  words,
  groups,
  set,
  lead,
  countOf,
  onApply,
  selectBox = PlainSelect,
}: {
  /** A `select` section's box, the screen's own, a part the components never import; left out, Mantine's. */
  selectBox?: SelectBox;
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
          selectBox={selectBox}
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
  selectBox: SelectBoxOf,
}: {
  selectBox: SelectBox;
  words: FilterWords;
  groups: FilterGroup[];
  countOf: (draft: Record<string, string>) => number;
  onApply: (draft: Record<string, string>) => void;
}) {
  const id = useId();
  const applied = () => Object.fromEntries(groups.map(({ key, chosen }) => [key, chosen]));
  const [started, setDraft] = useState<Record<string, string>>(applied);
  // a section that came while the drawer was open (a list still being read) starts from what is applied
  const draft = { ...applied(), ...started };
  const kept = countOf(draft);
  const multi = new Set(groups.filter((group) => group.multi === true).map(({ key }) => key));
  /** Whether a choice is on in the draft: a multi filter's keys are a comma list, and '' ("All") is on while none is. */
  const isOn = (key: string, value: string) =>
    multi.has(key) && value !== '' ? draft[key].split(',').includes(value) : draft[key] === value;
  /** The draft after a press: a multi filter toggles the key in its list, the others take it. */
  const pressed = (key: string, value: string) => {
    if (!multi.has(key) || value === '') return { ...draft, [key]: value };
    const now = draft[key].split(',').filter((one) => one !== '');
    const next = now.includes(value) ? now.filter((one) => one !== value) : [...now, value];
    return { ...draft, [key]: next.join(',') };
  };
  return (
    <>
      <Drawer.Body className={classes.body}>
        {groups.map((group) => {
          const { key, label, multi: several } = group;
          const choices = group.choicesFor?.(draft) ?? group.choices;
          if (group.choicesFor && choices.length === 0) return null;
          return (
            <section key={key} className={classes.section}>
              <h3 id={`${id}-${key}`} className={classes.name}>
                {label}
              </h3>
              {group.kind === 'select' ? (
                <SelectBoxOf
                  labelledBy={`${id}-${key}`}
                  title={label}
                  choices={choices}
                  value={draft[key]}
                  onChange={(value) => setDraft({ ...draft, [key]: value })}
                />
              ) : (
                <div
                  role={several === true ? 'group' : 'radiogroup'}
                  aria-labelledby={`${id}-${key}`}
                  className={classes.choices}
                >
                  {choices.map(({ value, label: text, slot }) => (
                    <button
                      key={value}
                      type="button"
                      role={several === true ? 'checkbox' : 'radio'}
                      aria-checked={isOn(key, value)}
                      className={
                        isOn(key, value) ? `${classes.choice} ${classes.chosen}` : classes.choice
                      }
                      onClick={() => setDraft(pressed(key, value))}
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
              )}
              {group.kind === 'range' && (
                <div className={classes.range}>
                  {group.box(draft[key], (next) => setDraft({ ...draft, [key]: next }))}
                </div>
              )}
            </section>
          );
        })}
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
