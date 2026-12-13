import type { PermissionArea, PermissionId } from '@credo/shared';
import { Checkbox, Group, Stack, Text, VisuallyHidden } from '@mantine/core';
import { IconMinus } from '@tabler/icons-react';
import { useId } from 'react';
import { PHONE_QUERY, TONES, TYPE } from '../../design-system/tokens';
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

/** One feature's rights as a framed box: its title, a first row of rights (see, add, change, delete, those the feature has) and a second row of the feature's other rights, `box` read from the catalogue. Every right is one tick with its short word, the row wrapping where it does not fit and, on a phone, two equal columns each 44 px high (36 px from 1200); a tick's accessible name is the right's whole name. `shown` says what each right comes to here: ticked, not, or `undefined` where a position's departments differ, drawn as a dash in a pale box, not a filled one, so that it does not read as granted. A right this level sets differently from the level above carries an orange dot (`dotted`), and `differs` is the dot's words for a reader of the screen. A press (`onPress`) turns the tick over; the screen decides what it stores. `reading` draws the ticks disabled. `needs` gives the line of a right granted while the one it needs is refused, drawn at the box's foot in the warning tone and tied to its control. */
export function RightsBox({
  box,
  shown,
  dotted,
  reading,
  differs,
  onPress,
  needs,
}: {
  box: BoxRights;
  shown: (id: PermissionId) => boolean | undefined;
  dotted: (id: PermissionId) => boolean;
  reading?: boolean;
  differs: string;
  onPress: (id: PermissionId) => void;
  needs: (id: PermissionId) => string | undefined;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const base = useId();
  const lineOf = (id: PermissionId) => `${base}-${id}`;
  const right = ({ id, name, short }: BoxRight) => {
    const here = shown(id);
    const dot = dotted(id);
    const warn = needs(id);
    const describedBy =
      [warn === undefined ? '' : lineOf(id), dot ? `${lineOf(id)}-dot` : '']
        .filter((one) => one !== '')
        .join(' ') || undefined;
    return (
      <div
        key={id}
        className={classes.tick}
        data-dotted={dot ? '' : undefined}
        data-depends={here === undefined ? '' : undefined}
      >
        <Checkbox
          classNames={{ inner: classes.inner }}
          label={short}
          aria-label={name}
          aria-describedby={describedBy}
          checked={here === true}
          indeterminate={here === undefined}
          disabled={reading}
          onChange={() => onPress(id)}
        />
        {dot && <VisuallyHidden id={`${lineOf(id)}-dot`}>{differs}</VisuallyHidden>}
      </div>
    );
  };
  const row = (rights: BoxRight[]) =>
    rights.length === 0 ? null : (
      <div className={phone ? classes.twoColumns : classes.ticks}>{rights.map(right)}</div>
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

/** The one line above the boxes that says what the marks mean: the dash (a position's right that depends on the department, where `depends` is given) and the orange dot (`differs`). */
export function RightsKey({ depends, differs }: { depends?: string; differs: string }) {
  return (
    <Group gap="lg" className={classes.key}>
      {depends !== undefined && (
        <Group gap={4} wrap="nowrap">
          <span className={classes.keyBox} aria-hidden>
            <IconMinus size={12} />
          </span>
          <Text {...TYPE.caption}>{depends}</Text>
        </Group>
      )}
      <Group gap={4} wrap="nowrap">
        <span className={classes.keyDot} aria-hidden />
        <Text {...TYPE.caption}>{differs}</Text>
      </Group>
    </Group>
  );
}
