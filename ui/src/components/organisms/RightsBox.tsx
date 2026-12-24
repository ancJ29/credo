import type { PermissionArea, PermissionId } from '@credo/shared';
import { Box, Checkbox, Group, Stack, Text, VisuallyHidden } from '@mantine/core';
import { IconMinus } from '@tabler/icons-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Fold } from '../atoms/Fold';
import { PHONE_QUERY, TONES, TYPE } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';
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

/** One feature's rights as a framed box: its title, a first row of rights (see, add, change, delete, those the feature has) and a second row of the feature's other rights, `box` read from the catalogue. Every right is one tick with its short word, the row wrapping where it does not fit and, on a phone, two equal columns each 44 px high (36 px from 1200); a tick's accessible name is the right's whole name. `shown` says what each right comes to here: ticked, not, or `undefined` where a position's departments differ, drawn as a dash in a pale box, not a filled one, so that it does not read as granted. A right this level sets differently from the level above carries an orange dot (`dotted`), and `differs` is the dot's words for a reader of the screen. A press (`onPress`) turns the tick over; the screen decides what it stores. `reading` draws the ticks disabled. `needs` gives the line of a right granted while the one it needs is refused, drawn at the box's foot in the warning tone and tied to its control. Where the box has more than one right and `onPressAll` is given, a tick stands before the title, in the title's row, the title being its label: ticked where every right is, empty where none is, else a dash (a pale one where none is allowed for sure and some right depends on the department); `all` is its accessible name, and a press calls `onPressAll` once, the screen deciding what the whole box stores. `fold` (opt-in, a phone only) draws the box as one closed ruled `Fold` row, the box's title its head and, as its grey line, the short words of the rights `shown` gives ("Không có quyền" where none, "Tùy phòng ban" where every right depends on the department), the orange dot on its head where any right is dotted; the ticks are inside, and a box that is edited has the tick before the title heading them, with its words, where it is left out of the head; without it, or off a phone, the box is drawn as before. */
export function RightsBox({
  box,
  shown,
  dotted,
  reading,
  differs,
  onPress,
  needs,
  all,
  onPressAll,
  fold,
}: {
  box: BoxRights;
  shown: (id: PermissionId) => boolean | undefined;
  dotted: (id: PermissionId) => boolean;
  reading?: boolean;
  differs: string;
  onPress: (id: PermissionId) => void;
  needs: (id: PermissionId) => string | undefined;
  all?: string;
  onPressAll?: () => void;
  fold?: boolean;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const base = useId();
  const allId = `${base}-all`;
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
  const allState = (ids: PermissionId[]) => {
    const here = ids.map(shown);
    const every = here.every((one) => one === true);
    const none = !here.some((one) => one === true);
    return {
      every,
      indeterminate: !every && !(none && here.every((one) => one === false)),
      depends: none && here.some((one) => one === undefined) ? '' : undefined,
    };
  };
  // Folded and edited, the tick before the title is not drawn: the same tick, with its words, heads the area's rights inside.
  const allTick = () => {
    const ids = [...box.first, ...box.second].map(({ id }) => id);
    if (reading === true || onPressAll === undefined || all === undefined || ids.length < 2) {
      return null;
    }
    const { every, indeterminate, depends } = allState(ids);
    return (
      <div className={classes.tick} data-depends={depends}>
        <Checkbox
          classNames={{ inner: classes.inner }}
          label={all}
          checked={every}
          indeterminate={indeterminate}
          onChange={onPressAll}
        />
      </div>
    );
  };
  const titleRow = () => {
    const ids = [...box.first, ...box.second].map(({ id }) => id);
    if (onPressAll === undefined || all === undefined || ids.length < 2) {
      return (
        <Text {...TYPE.bodyStrong} role="heading" aria-level={4}>
          {box.title}
        </Text>
      );
    }
    const { every, indeterminate, depends } = allState(ids);
    return (
      <Group gap="xs" wrap="nowrap" className={classes.tick} data-depends={depends}>
        <Checkbox
          classNames={{ inner: classes.inner }}
          id={allId}
          aria-label={all}
          checked={every}
          indeterminate={indeterminate}
          disabled={reading}
          onChange={onPressAll}
        />
        <Text
          {...TYPE.bodyStrong}
          component="label"
          htmlFor={allId}
          role="heading"
          aria-level={4}
          className={classes.title}
        >
          {box.title}
        </Text>
      </Group>
    );
  };
  const warnings = [...box.first, ...box.second].flatMap(({ id, short }) => {
    const warn = needs(id);
    return warn === undefined ? [] : [{ id, text: `${short}: ${warn}` }];
  });
  const warningLines = warnings.map(({ id, text }) => (
    <Text key={id} id={lineOf(id)} size="xs" c={TONES.warning}>
      {text}
    </Text>
  ));
  if (fold === true && phone) {
    const given = [...box.first, ...box.second].filter(({ id }) => shown(id) === true);
    // Nothing given for sure because every right follows the departments, which differ: the ticks' own words, never "none".
    const depends = [...box.first, ...box.second].every(({ id }) => shown(id) === undefined);
    const marked = [...box.first, ...box.second].some(({ id }) => dotted(id));
    return (
      <Stack gap={0} role="group" aria-label={box.title}>
        <Box pos="relative">
          <Fold
            ruled
            title={box.title}
            line={
              given.length === 0
                ? t(depends ? 'permissions.dependsDepartment' : 'permissions.none')
                : given.map((one) => one.short).join(' · ')
            }
            lineEmpty={given.length === 0}
          >
            <Stack gap="xs" pb="xs">
              {allTick()}
              {row(box.first)}
              {row(box.second)}
              {warningLines}
            </Stack>
          </Fold>
          {marked && (
            <>
              <span className={classes.headDot} data-head-dot aria-hidden />
              <VisuallyHidden>{differs}</VisuallyHidden>
            </>
          )}
        </Box>
      </Stack>
    );
  }
  return (
    <Stack gap="xs" className={classes.box} role="group" aria-label={box.title}>
      {titleRow()}
      {row(box.first)}
      {row(box.second)}
      {warningLines}
    </Stack>
  );
}

/** The one line above the boxes that says what the marks mean: the dash (a position's right that depends on the department, where `depends` is given) and the orange dot (`differs`, given once a dot is drawn). */
export function RightsKey({ depends, differs }: { depends?: string; differs?: string }) {
  const icons = useIconSizes();
  return (
    <Group gap="lg" className={classes.key}>
      {depends !== undefined && (
        <Group gap={4} wrap="nowrap">
          <span className={classes.keyBox} aria-hidden>
            <IconMinus size={icons.inline} />
          </span>
          <Text {...TYPE.caption}>{depends}</Text>
        </Group>
      )}
      {differs !== undefined && (
        <Group gap={4} wrap="nowrap">
          <span className={classes.keyDot} aria-hidden />
          <Text {...TYPE.caption}>{differs}</Text>
        </Group>
      )}
    </Group>
  );
}
