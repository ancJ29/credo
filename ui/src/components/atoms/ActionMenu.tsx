import { ActionIcon, Drawer, Group, Menu, UnstyledButton } from '@mantine/core';
import { IconDots } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { PHONE_QUERY, PRESS, PRESS_QUERY, TONES } from '../../design-system/tokens';
import classes from './ActionMenu.module.css';
import { BottomSheet } from './BottomSheet';
import { useMatches } from '../../useMatches';
import { useIconSizes, useSizedIcon } from '../../iconSizes';

// One act of the menu: its words and icon, what it does, and whether it is a danger.
export type MenuAct = { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean };

/** The button of three dots and the menu of acts it opens (open by itself, or held open by `opened` and `onChange` where its parent draws it in more than one form), each with its words and icon: the dangers come last, after a line, in the danger tone, so what opens a confirm is never read as a plain act. On a phone the acts are not a popover but a bottom sheet, one row of 52 px an act (its icon, grey, before its words, which are at weight 500, where it has one; a hairline between every act, the dangers last in their tone). A `bare` menu is that sheet alone, with no button, for a parent that opens it from a press elsewhere (a phone’s row): it is open as `opened` says and `onChange(false)` closes it. */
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
  const [node, watch] = useState<HTMLButtonElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY) || bare === true;
  const press = useMatches(node, PRESS_QUERY);
  const icons = useIconSizes();
  const sized = useSizedIcon();
  const [own, setOwn] = useState(false);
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
      size={press ? PRESS : 'input-sm'}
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
        <BottomSheet opened={opened ?? own} onClose={close} title={label}>
          <Drawer.Body className={classes.body}>
            {[...plain, ...dangers].map(({ label: words, icon, onClick, danger }) => (
              <UnstyledButton
                key={words}
                className={classes.act}
                data-danger={danger || undefined}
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
            ))}
          </Drawer.Body>
        </BottomSheet>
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
