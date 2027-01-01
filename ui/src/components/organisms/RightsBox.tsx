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

/** See its gallery entry. */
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
  // One line a needed right that is missing, naming every right of the box that wants it; its id is the first of them.
  const missing = new Map<string, { id: PermissionId; shorts: string[] }>();
  const lineFor = new Map<PermissionId, string>();
  for (const { id, short } of [...box.first, ...box.second]) {
    const what = needs(id);
    if (what === undefined) continue;
    const held = missing.get(what) ?? { id, shorts: [] };
    held.shorts.push(short);
    missing.set(what, held);
    lineFor.set(id, lineOf(held.id));
  }
  const right = ({ id, name, short }: BoxRight) => {
    const here = shown(id);
    const dot = dotted(id);
    const describedBy =
      [lineFor.get(id) ?? '', dot ? `${lineOf(id)}-dot` : '']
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
          label={t('permissions.allShort')}
          aria-label={all}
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
  const warningLines = [...missing].map(([what, { id, shorts }]) => (
    <Text key={id} id={lineOf(id)} size="xs" c={TONES.warning}>
      {t('permissions.needs', { rights: shorts.join(', '), what })}
    </Text>
  ));
  if (fold === true && phone) {
    const given = [...box.first, ...box.second].filter(({ id }) => shown(id) === true);
    // Nothing given for sure and a right follows the departments, which differ: the ticks' own words. "None" only where every right is refused.
    const depends = [...box.first, ...box.second].some(({ id }) => shown(id) === undefined);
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
