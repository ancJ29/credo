import { Group, Title } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { BackLink } from '../atoms/BackLink';
import { IconAction } from '../atoms/IconAction';

/** A phone page’s one title row, 44 px tall: the way back at its start where the page is a record’s (an arrow alone, or, given its short words, a chevron and the words, the full words its name for a reader), the title where it is a list’s (a level-2 heading at the list title’s size, kept to one line), and the page’s icon acts at its end, the last of them its main act in the brand’s colour. */
export function TitleRow({
  title,
  back,
  acts,
}: {
  title?: string;
  back?: { to: string; label: string; words?: string };
  acts?: ReactNode;
}) {
  return (
    <Group gap="xs" wrap="nowrap" h={44} justify="space-between">
      <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
        {back?.words !== undefined && (
          <BackLink href={back.to} label={back.label} tall>
            {back.words}
          </BackLink>
        )}
        {back && back.words === undefined && (
          <IconAction
            to={back.to}
            label={back.label}
            icon={<IconArrowLeft size={ICON_SIZES.bar} aria-hidden />}
          />
        )}
        {title && (
          <Title {...TYPE.listTitle} lineClamp={1}>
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
