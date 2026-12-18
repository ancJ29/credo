import { Tag } from '../atoms/Tag';
import { Box, Group, Stack, Text, VisuallyHidden } from '@mantine/core';
import { IconCheck, IconCircle, IconCircleFilled } from '@tabler/icons-react';
import { ICON_SIZES, SPACING, TONES, TYPE, WEIGHTS } from '../../design-system/tokens';

/** One step of the path: its key, its word, whether it is passed, where the record stands or still ahead, and the company's word under it where the record stands at a status of its own in this step. */
export type PathStep = {
  key: string;
  word: string;
  at: 'passed' | 'here' | 'ahead';
  note?: string;
};

/** The steps a record goes through, in a row under the page’s head: each its word, a tick where it is passed, a filled mark and a bold word where the record stands, and an empty mark, dimmed, where it is still ahead. Under the step the record stands at, the company’s own word for where it stands, as a tag, where that differs. It is given the steps and knows no kind or status; a record with none (a cancelled one) draws nothing. A reader of the screen hears the one the record is at as the current step, and each other’s state. */
export function OrderPath({
  label,
  steps,
  words,
}: {
  label: string;
  steps: readonly PathStep[];
  words: { passed: string; ahead: string };
}) {
  if (steps.length === 0) return null;
  return (
    <Stack gap={SPACING.xs} role="group" aria-label={label}>
      <Text {...TYPE.caption}>{label}</Text>
      <Group
        component="ol"
        gap={SPACING.md}
        align="flex-start"
        m={0}
        p={0}
        style={{ listStyle: 'none' }}
      >
        {steps.map(({ key, word, at, note }) => (
          <Box
            component="li"
            key={key}
            data-at={at}
            aria-current={at === 'here' ? 'step' : undefined}
          >
            <Stack gap={0}>
              <Group gap={SPACING.xs} wrap="nowrap" c={at === 'passed' ? TONES.success : undefined}>
                {at === 'passed' && <IconCheck size={ICON_SIZES.field} aria-hidden />}
                {at === 'here' && <IconCircleFilled size={ICON_SIZES.field} aria-hidden />}
                {at === 'ahead' && <IconCircle size={ICON_SIZES.field} aria-hidden />}
                <Text
                  span
                  inherit
                  fw={at === 'here' ? WEIGHTS.emphasis : undefined}
                  c={at === 'ahead' ? 'dimmed' : undefined}
                >
                  {word}
                </Text>
                {at !== 'here' && (
                  <VisuallyHidden>{at === 'passed' ? words.passed : words.ahead}</VisuallyHidden>
                )}
              </Group>
              {note !== undefined && (
                <Box pl={ICON_SIZES.field + 8}>
                  <Tag>{note}</Tag>
                </Box>
              )}
            </Stack>
          </Box>
        ))}
      </Group>
    </Stack>
  );
}
