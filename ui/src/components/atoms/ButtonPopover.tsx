import { Popover } from '@mantine/core';
import { useRef, useState, type ReactNode } from 'react';
import { WIDTHS } from '../../design-system/tokens';

/** A button that opens a popover under it, at the end of its row: the screen gives the button (`button`, any one button, with its badge where it has one) and what the popover holds (`children`); the popover is `WIDTHS.popover` wide, drawn where the part stands (a press on what it holds is no press outside). A press on the button opens and closes it; a press outside or Escape closes it and the focus goes back to the button; a drop-down inside it answers its own Escape first, so the popover closes on the next one. */
export function ButtonPopover({ button, children }: { button: ReactNode; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  const target = useRef<HTMLSpanElement>(null);
  const change = (next: boolean) => {
    setOpened(next);
    if (!next) target.current?.querySelector('button')?.focus();
  };
  return (
    <Popover
      opened={opened}
      onChange={change}
      position="bottom-end"
      withinPortal={false}
      floatingStrategy="fixed"
      width={WIDTHS.popover}
      // Escape is heard below: from the button it closes the popover, and from an open drop-down inside it closes that first.
      closeOnEscape={false}
    >
      <Popover.Target>
        <span
          ref={target}
          onClick={() => change(!opened)}
          // The press stays on the button while the popover is open, so its Escape is heard here.
          onKeyDown={(event) => event.key === 'Escape' && opened && change(false)}
          style={{ display: 'inline-flex' }}
        >
          {button}
        </span>
      </Popover.Target>
      <Popover.Dropdown
        onKeyDown={(event) => {
          // A drop-down inside answers its own Escape first; the popover closes on the next one.
          const inside = event.target as HTMLElement;
          if (event.key === 'Escape' && inside.getAttribute('aria-expanded') !== 'true')
            change(false);
        }}
      >
        {children}
      </Popover.Dropdown>
    </Popover>
  );
}
