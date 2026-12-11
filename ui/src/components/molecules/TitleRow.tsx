import { Group, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { PRESS, TYPE } from '../../design-system/tokens';
import { BackLink } from '../atoms/BackLink';

// A title row's way back: where it leads, its name for a reader of the screen and the parent's name drawn beside the chevron.
export type TitleBack = { to: string; label: string; words: string };

/** A phone page’s one title row, at least 44 px tall: the way back at its start where the page has a parent (a chevron and the parent’s name, the full words its name for a reader, on every page, whatever the title’s length), the title where it has one (a level-2 heading at the size of its page’s `level`: a list’s or a tab page’s, the default, at the list title’s size, a form’s or a record’s at the page title’s, with a way back before it or not; it takes a second line where it is long, never cut), and the page’s icon acts at its end, the last of them its main act in the brand’s colour. Given `look="calm"` the title is 26 px and the acts reach 8 px into the page’s side, so the last stands 8 px from the screen’s edge. */
export function TitleRow({
  title,
  level = 'list',
  back,
  acts,
  look,
}: {
  title?: string;
  level?: 'list' | 'page';
  back?: TitleBack;
  acts?: ReactNode;
  look?: 'calm';
}) {
  return (
    <Group
      gap="xs"
      wrap="nowrap"
      mih={PRESS}
      justify="space-between"
      style={
        look === 'calm' ? { marginInlineEnd: 'calc(-8px * var(--credo-scale, 1))' } : undefined
      }
    >
      <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
        {back && (
          <BackLink href={back.to} label={back.label} tall>
            {back.words}
          </BackLink>
        )}
        {title && (
          <Title
            {...(level === 'list' ? TYPE.listTitle : TYPE.pageTitle)}
            style={
              look === 'calm' && level === 'list'
                ? { '--title-fz': 'var(--credo-list-title-size)' }
                : undefined
            }
          >
            {title}
          </Title>
        )}
      </Group>
      {acts && (
        <Group gap={0} wrap="nowrap">
          {acts}
        </Group>
      )}
    </Group>
  );
}
