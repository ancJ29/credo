import {
  type CustomField,
  type FlowConfig,
  type FlowColour,
  type FlowIcon,
  type Language,
  sameValue,
} from '@credo/shared';

type Status = FlowConfig['kinds'][string]['statuses'][number];
/** A step as one side draws it: its two words, its stage, and the colour and icon it names. */
export type StepSide = {
  word: string;
  stage: string;
  colour?: FlowColour | undefined;
  icon?: FlowIcon | undefined;
};
export type StepDiff = {
  kind: string;
  key: string;
  /** The step's word in the reader's language, the file's where it has the step, and its key. */
  name: string;
  now: StepSide | null;
  file: StepSide | null;
};

/** What of a status a row can show: its names (the button's too), its colour and its icon. */
const shownOf = (status: Status | undefined) =>
  status && [status.word, status.act, status.colour, status.icon];

const sideOf = (status: Status | undefined, language: Language): StepSide | null =>
  status
    ? {
        word: [
          `${status.word.vi} / ${status.word.en}`,
          ...(status.act ? [status.act[language]] : []),
        ].join(' · '),
        stage: status.stage,
        colour: status.colour,
        icon: status.icon,
      }
    : null;

/** The steps a file's line would change the look or the name of, or add or take out, one each. */
export function stepDiffs(now: FlowConfig, file: FlowConfig, language: Language): StepDiff[] {
  return Object.keys({ ...now.kinds, ...file.kinds }).flatMap((kind) => {
    const mine = now.kinds[kind]?.statuses ?? [];
    const theirs = file.kinds[kind]?.statuses ?? [];
    const keys = new Set([...mine, ...theirs].map(({ key }) => key));
    return [...keys].flatMap((key) => {
      const was = mine.find((one) => one.key === key);
      const is = theirs.find((one) => one.key === key);
      return sameValue(shownOf(was), shownOf(is))
        ? []
        : [
            {
              kind,
              key,
              name: `${(is ?? was)!.word[language]} (${kind}/${key})`,
              now: sideOf(was, language),
              file: sideOf(is, language),
            },
          ];
    });
  });
}

/** Whether two lines differ beyond what `stepDiffs` lists: the moves, the goods, the rules. */
export function lineDiffersElsewhere(now: FlowConfig, file: FlowConfig): boolean {
  const rest = ({ kinds, rules }: FlowConfig) => ({
    rules,
    kinds: Object.fromEntries(
      Object.entries(kinds).map(([kind, { statuses: _statuses, ...other }]) => [kind, other]),
    ),
  });
  return !sameValue(rest(now), rest(file));
}

export type OptionDiff = { value: string; now: string | null; file: string | null };

/** The options of a field both sides hold whose names differ, or that one side lacks. */
export function optionDiffs(now: CustomField, file: CustomField): OptionDiff[] {
  const values = new Set([...now.options, ...file.options].map(({ value }) => value));
  return [...values].flatMap((value) => {
    const named = (field: CustomField) => {
      const label = field.options.find((one) => one.value === value)?.label;
      return label ? `${label.vi} / ${label.en}` : null;
    };
    const was = named(now);
    const is = named(file);
    return was === is ? [] : [{ value, now: was, file: is }];
  });
}
