import { Button, Drawer, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PHONE_QUERY,
  PRESS,
  SPACING,
  TONES,
  TOKENS,
  TYPE,
  WEIGHTS,
  WIDTHS,
} from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { useMatches } from '../../useMatches';
import { DetailField, type Mark } from '../molecules/DetailField';
import { Unbroken } from '../molecules/TitleRow';
import classes from './Sheet.module.css';

// One act of the sheet’s row: its words and icon, and what it does or the address it follows.
export type SheetAct = { label: string; icon: ReactNode; onClick?: () => void; href?: string };

// A section of the sheet: its title, and its fields, each a label over its value with a mark where it has one, or in place of them a body (an address, a note, goods): plain words are drawn in the text style, any other body (blocks such as a list of goods, which a paragraph cannot hold) as it is given. A field with no value is not drawn, nor a section left with nothing.
export type SheetSection = {
  title: string;
  fields?: { label: string; value?: string; mark?: Mark; badge?: boolean }[];
  body?: ReactNode;
};

// The sheet’s foot: the main act at the end, and at the start an act that opens a confirm, in the danger tone where it is a danger.
export type SheetFoot = {
  main: { label: string; onClick: () => void };
  start?: { label: string; onClick: () => void; danger?: boolean };
};

/** A record’s quick view over its list: a drawer from the right edge of the screen from 768, the full height of the screen, 480 px wide or 30 % of the screen’s width, the larger, whatever it holds, and never wider than the screen, and a bottom sheet on a phone, drawn where it stands, never in a portal. Its head is a lead (the avatar), the title (`whole`, a code inside it, is never broken across two lines), tags and the line under them; a row of acts (two to a row on a phone, none given draws no row), the sections (fields two to a row, one on a phone, only those that hold a value, or a body in place of fields (plain words in the text style, any other body as it is given); a section with nothing is not drawn) and a foot that stays in view, an act at the start that opens a confirm, in the danger tone where it is a danger and never filled, the main at the end. As it opens it remembers what held the focus, and gives it back when a press outside, the cross or Escape closes it (not when an act or the foot leads away). */
export function Sheet({
  opened,
  onClose,
  lead,
  title,
  whole,
  tags,
  line,
  acts,
  sections,
  foot,
}: {
  opened: boolean;
  onClose: () => void;
  lead?: ReactNode;
  title: string;
  whole?: string;
  tags?: ReactNode;
  line?: ReactNode;
  acts: SheetAct[];
  sections: SheetSection[];
  foot: SheetFoot;
}) {
  const { t } = useTranslation();
  const [node, watch] = useState<HTMLSpanElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  // From the phone's break: `WIDTHS.sheet` or `TOKENS.sheetShare` of the screen, the larger, and never wider than the screen.
  const width = `min(max(${WIDTHS.sheet}px, ${TOKENS.sheetShare}), 100%)`;
  // What held the focus as it opened (the name that was pressed), which Mantine gives back only to a drawer drawn before it opened.
  const before = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!opened) return;
    const held = document.activeElement;
    before.current = held instanceof HTMLElement && held !== document.body ? held : null;
  }, [opened]);
  const leave = () => {
    onClose();
    const back = before.current;
    if (back) setTimeout(() => back.isConnected && back.focus());
  };
  const drawn = sections.flatMap(({ title: heading, fields = [], body }) => {
    const held = fields.filter(({ value }) => value !== undefined && value !== '');
    return body || held.length > 0 ? [{ heading, held, body }] : [];
  });
  return (
    <>
      <span ref={watch} hidden />
      <Drawer.Root
        opened={opened}
        onClose={leave}
        withinPortal={false}
        position={phone ? 'bottom' : 'right'}
        size={phone ? '90%' : width}
        // Drawn in the page, Mantine's fixed `inner` has no left edge, so it starts where the page's text does and the
        // drawer hangs off the screen at 768 (`Dialog` has the same fix). Pinned to the screen's edge.
        styles={{
          inner: { insetInlineStart: 0 },
          // The panel is placed against the screen's edge itself, so it is full height at the right whatever the
          // drawer's own flex alignment does in the page: at the end from 768, at the foot on a phone. Being fixed it
          // is out of the drawer's flex, which no longer gives it its size, so from 768 its width is said here too.
          content: phone
            ? { position: 'fixed', insetInline: 0, bottom: 0 }
            : {
                position: 'fixed',
                top: 0,
                bottom: 0,
                insetInlineEnd: 0,
                height: '100dvh',
                width,
              },
        }}
      >
        <Drawer.Overlay />
        <Drawer.Content className={classes.content}>
          <Drawer.Header>
            <Group gap="md" wrap="nowrap" flex={1} align="flex-start">
              {lead}
              <Stack gap={4}>
                <Drawer.Title fw={WEIGHTS.emphasis}>
                  {whole === undefined ? title : <Unbroken title={title} piece={whole} />}
                </Drawer.Title>
                {tags && (
                  <Group gap="xs" className={classes.tags}>
                    {tags}
                  </Group>
                )}
                {line && <Text {...TYPE.caption}>{line}</Text>}
              </Stack>
            </Group>
            <Drawer.CloseButton aria-label={t('parts.close')} size={PRESS} />
          </Drawer.Header>
          <Drawer.Body className={classes.body}>
            <Stack gap="lg">
              {acts.length > 0 && (
                <Group gap="xs" className={classes.acts}>
                  {acts.map(({ label, icon, onClick, href }) => (
                    <ActionButton
                      key={label}
                      meaning="other"
                      icon={icon}
                      onClick={onClick}
                      href={href}
                    >
                      {label}
                    </ActionButton>
                  ))}
                </Group>
              )}
              {drawn.map(({ heading, held, body }) => (
                <Stack key={heading} gap={SPACING.sm}>
                  <Title order={3} {...TYPE.sectionLabel} tt="none" lts={0}>
                    {heading}
                  </Title>
                  {body ? (
                    typeof body === 'string' ? (
                      <Text
                        {...(phone ? TYPE.fieldValuePhone : { size: 'sm' })}
                        className={classes.text}
                      >
                        {body}
                      </Text>
                    ) : (
                      body
                    )
                  ) : (
                    <SimpleGrid cols={{ base: 1, sm: 2 }}>
                      {held.map(({ label, value, mark, badge }) => (
                        <DetailField
                          key={label}
                          label={label}
                          value={value}
                          mark={mark}
                          badge={badge}
                        />
                      ))}
                    </SimpleGrid>
                  )}
                </Stack>
              ))}
            </Stack>
          </Drawer.Body>
          <div className={classes.foot}>
            <Group justify="space-between" wrap="nowrap">
              {foot.start ? (
                <Button
                  variant="subtle"
                  size="sm"
                  color={foot.start.danger ? TONES.danger : undefined}
                  fw={WEIGHTS.emphasis}
                  onClick={foot.start.onClick}
                >
                  {foot.start.label}
                </Button>
              ) : (
                <span />
              )}
              <ActionButton meaning="main" onClick={foot.main.onClick}>
                {foot.main.label}
              </ActionButton>
            </Group>
          </div>
        </Drawer.Content>
      </Drawer.Root>
    </>
  );
}
