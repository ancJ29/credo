import { Group, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';
import { BackLink } from '../atoms/BackLink';

/** A phone page’s one title row, at least 44 px tall: the way back at its start where the page has a parent (a chevron and the parent’s name, the full words its name for a reader, on every page, whatever the title’s length), the title where it has one (a level-2 heading that takes a second line where it is long, never cut), and the page’s icon acts at its end, the last of them its main act in the brand’s colour. */
export function TitleRow({
  title,
  back,
  acts,
}: {
  title?: string;
  back?: { to: string; label: string; words: string };
  acts?: ReactNode;
}) {
  return (
    <Group gap="xs" wrap="nowrap" mih={44} justify="space-between">
      <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
        {back && (
          <BackLink href={back.to} label={back.label} tall>
            {back.words}
          </BackLink>
        )}
        {title && <Title {...(back ? TYPE.pageTitle : TYPE.listTitle)}>{title}</Title>}
      </Group>
      {acts && (
        <Group gap={0} wrap="nowrap">
          {acts}
        </Group>
      )}
    </Group>
  );
}
