import { ActionIcon, Divider, Drawer, Group, Menu, UnstyledButton } from '@mantine/core';
import { IconDots } from '@tabler/icons-react';
import { Fragment, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, PRESS_QUERY, SHEET_VARS, TONES, TOKENS } from '../../design-system/tokens';
import classes from './ActionMenu.module.css';
import handleClasses from './SheetHandle.module.css';
import { useIconSizes, useMatches, useSheetPull, useSizedIcon } from '../../useMatches';

// One act of the menu: its words and icon, what it does, and whether it is a danger.
export type MenuAct = { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean };

/** The button of three dots and the menu of acts it opens (open by itself, or held open by `opened` and `onChange` where its parent draws it in more than one form), each with its words and icon: the dangers come last, after a line, in the danger tone, so what opens a confirm is never read as a plain act. On a phone the acts are not a popover but a bottom sheet, one row of 52 px an act (its icon before its words where it has one, a line before the dangers). A `bare` menu is that sheet alone, with no button, for a parent that opens it from a press elsewhere (a phone’s row): it is open as `opened` says and `onChange(false)` closes it. */
export function ActionMenu({
  label,
  acts,
  opened,
  onChange,
  describedBy,
  bare,
}: {
  label: string;
  acts: MenuAct[];
  opened?: boolean;
  onChange?: (opened: boolean) => void;
  describedBy?: string;
  bare?: boolean;
}) {
  const { t } = useTranslation();
  const [node, watch] = useState<HTMLButtonElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY) || bare === true;
  const press = useMatches(node, PRESS_QUERY);
  const icons = useIconSizes();
  const sized = useSizedIcon();
  const [own, setOwn] = useState(false);
  const pull = useSheetPull(() => (onChange ? onChange(false) : setOwn(false)));
  const plain = acts.filter(({ danger }) => !danger);
  const dangers = acts.filter(({ danger }) => danger);
  const item = ({ label: words, icon, onClick, danger }: MenuAct) => (
    <Menu.Item
      key={words}
      leftSection={sized(icon)}
      color={danger ? TONES.danger : undefined}
      onClick={onClick}
    >
      {words}
    </Menu.Item>
  );
  const button = (
    <ActionIcon
      ref={watch}
      variant="default"
      size={press ? 44 : 'input-sm'}
      aria-label={label}
      aria-describedby={describedBy}
      aria-haspopup={phone ? 'dialog' : undefined}
      onClick={phone ? () => (onChange ? onChange(!opened) : setOwn(!own)) : undefined}
    >
      <IconDots size={icons.button} />
    </ActionIcon>
  );
  if (phone) {
    const close = () => (onChange ? onChange(false) : setOwn(false));
    return (
      <>
        {!bare && button}
        {/* An atom cannot import the menu sheet organism, so the sheet is Mantine's own drawer dressed as it is: a grab handle (the sheet handle's strip, its pull the same hook), the name in bold as the title with a close, the acts as rows of 52 px, the dangers last in their tone. */}
        <Drawer.Root
          opened={opened ?? own}
          onClose={close}
          position="bottom"
          size="auto"
          withinPortal={false}
          vars={SHEET_VARS}
          styles={{
            inner: { insetInlineStart: 0 },
            content: { position: 'fixed', insetInline: 0, bottom: 0 },
          }}
        >
          <Drawer.Overlay />
          <Drawer.Content className={classes.content}>
            <div className={handleClasses.handle} data-testid="picker-handle" {...pull}>
              <div className={handleClasses.grip} aria-hidden />
            </div>
            <Drawer.Header>
              <Drawer.Title style={TOKENS.dialogTitle}>{label}</Drawer.Title>
              <Drawer.CloseButton aria-label={t('parts.close')} />
            </Drawer.Header>
            <Drawer.Body className={classes.body}>
              {[...plain, ...dangers].map(({ label: words, icon, onClick, danger }, index) => (
                <Fragment key={words}>
                  {danger && index === plain.length && plain.length > 0 && <Divider my="xs" />}
                  <UnstyledButton
                    w="100%"
                    mih={52}
                    px="md"
                    c={danger ? TONES.danger : undefined}
                    style={{ textAlign: 'left' }}
                    onClick={() => {
                      close();
                      onClick();
                    }}
                  >
                    <Group gap="md" wrap="nowrap">
                      {sized(icon)}
                      {words}
                    </Group>
                  </UnstyledButton>
                </Fragment>
              ))}
            </Drawer.Body>
          </Drawer.Content>
        </Drawer.Root>
      </>
    );
  }
  return (
    <Menu
      position="bottom-end"
      withinPortal={false}
      floatingStrategy="fixed"
      opened={opened}
      onChange={onChange}
    >
      <Menu.Target>{button}</Menu.Target>
      <Menu.Dropdown>
        {plain.map(item)}
        {plain.length > 0 && dangers.length > 0 && <Menu.Divider />}
        {dangers.map(item)}
      </Menu.Dropdown>
    </Menu>
  );
}
