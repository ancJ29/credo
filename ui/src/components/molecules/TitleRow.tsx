import { Group, Title } from '@mantine/core';
import { IconArrowLeft, IconChevronLeft } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { BackLink } from '../atoms/BackLink';
import { IconAction } from '../atoms/IconAction';

// What a 390 px row holds beside the chevron and one act, in px: the title's bold 22 px and the parent's name's 14 px, each by the average width of one letter.
const ROOM = 270;
const TITLE_LETTER = 11.5;
const WORDS_LETTER = 7.5;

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
  // The parent's name goes where it and the title would not fit one line.
  const words =
    back?.words !== undefined &&
    (title === undefined || title.length * TITLE_LETTER + back.words.length * WORDS_LETTER <= ROOM)
      ? back.words
      : undefined;
  return (
    <Group gap="xs" wrap="nowrap" h={44} justify="space-between">
      <Group gap="xs" wrap="nowrap" miw={0} flex={1}>
        {back && words !== undefined && (
          <BackLink href={back.to} label={back.label} tall>
            {words}
          </BackLink>
        )}
        {back && words === undefined && (
          <IconAction
            to={back.to}
            label={back.label}
            icon={
              back.words === undefined ? (
                <IconArrowLeft size={ICON_SIZES.bar} aria-hidden />
              ) : (
                <IconChevronLeft size={ICON_SIZES.bar} aria-hidden />
              )
            }
          />
        )}
        {title && (
          <Title {...(back ? TYPE.pageTitle : TYPE.listTitle)} lineClamp={1}>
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
