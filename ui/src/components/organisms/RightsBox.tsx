import type { PermissionArea, PermissionId, PermissionLayer } from '@credo/shared';
import { Checkbox, Stack, Text } from '@mantine/core';
import { useId } from 'react';
import { PermissionChoice, type Decision } from '../atoms/PermissionChoice';
import { PHONE_QUERY, TONES, TYPE, WIDE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './RightsBox.module.css';

/** One right of a box: its id, its whole name (the control's accessible name) and its short word. */
export type BoxRight = { id: PermissionId; name: string; short: string };

/** One box: its area, its title and its two rows of rights. */
export type BoxRights = {
  area: PermissionArea;
  title: string;
  first: BoxRight[];
  second: BoxRight[];
};

/** One feature's rights as a framed box: its title, a first row of rights (see, add, change, delete, those the feature has) and a second row of the feature's other rights, `box` read from the catalogue. A department's right (`mode` allow) is a tick with its short word, the row wrapping where it does not fit and, on a phone, two equal columns each 44 px high; a position's (`each`) is the three-way choice, from 1200 a right a column with its word over the small choice, four columns in both rows, below 1200 a row a right with its name over the choice (the line saying which icon is which is said once above the boxes, by the screen). A tick's accessible name is the right's whole name. `label` names the choices apart where several stand on a page; `needs` gives the line of a right granted while the one it needs is refused, drawn at the box's foot in the warning tone and tied to its control. */
export function RightsBox({
  label,
  box,
  mode,
  layer,
  onChange,
  words,
  needs,
}: {
  label: string;
  box: BoxRights;
  mode: 'allow' | 'each';
  layer: PermissionLayer;
  onChange: (id: PermissionId, value: boolean | undefined) => void;
  words: Record<Decision, string>;
  needs: (id: PermissionId) => string | undefined;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const wide = useMatches(null, WIDE_QUERY);
  const base = useId();
  const lineOf = (id: PermissionId) => `${base}-${id}`;
  const right = ({ id, name, short }: BoxRight) => {
    const warn = needs(id);
    const describedBy = warn === undefined ? undefined : lineOf(id);
    return mode === 'allow' ? (
      <div key={id} className={classes.tick}>
        <Checkbox
          label={short}
          aria-label={name}
          aria-describedby={describedBy}
          checked={layer[id] === true}
          onChange={(event) => onChange(id, event.currentTarget.checked)}
        />
      </div>
    ) : (
      <div key={id} className={classes.right}>
        <Text size="sm">{short}</Text>
        <PermissionChoice
          label={`${label}: ${name}`}
          describedBy={describedBy}
          value={layer[id] === undefined ? 'follow' : layer[id] ? 'allow' : 'refuse'}
          words={words}
          compact={phone || wide}
          onChange={(value) => onChange(id, value === 'follow' ? undefined : value === 'allow')}
        />
      </div>
    );
  };
  const row = (rights: BoxRight[]) =>
    rights.length === 0 ? null : (
      <div
        className={
          mode === 'allow'
            ? phone
              ? classes.twoColumns
              : classes.ticks
            : wide
              ? classes.columns
              : classes.rows
        }
      >
        {rights.map(right)}
      </div>
    );
  const warnings = [...box.first, ...box.second].flatMap(({ id, short }) => {
    const warn = needs(id);
    return warn === undefined ? [] : [{ id, text: `${short}: ${warn}` }];
  });
  return (
    <Stack gap="xs" className={classes.box} role="group" aria-label={box.title}>
      <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
        {box.title}
      </Text>
      {row(box.first)}
      {row(box.second)}
      {warnings.map(({ id, text }) => (
        <Text key={id} id={lineOf(id)} size="xs" c={TONES.warning}>
          {text}
        </Text>
      ))}
    </Stack>
  );
}
